import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const String apiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://localhost:4000',
);

const String _tokenKey = 'icelegends_v5_jwt_token';

String extractError(
  Object error, {
  String fallback = 'A apărut o eroare neașteptată. Încearcă din nou.',
}) {
  if (error is DioException) {
    final data = error.response?.data;
    final parsed = _extractErrorMessage(data);
    if (parsed != null) return parsed;

    return switch (error.type) {
      DioExceptionType.connectionTimeout ||
      DioExceptionType.sendTimeout ||
      DioExceptionType.receiveTimeout =>
        'Conexiunea la server a expirat. Verifică rețeaua.',
      DioExceptionType.connectionError =>
        'Nu se poate contacta serverul IceLegends.',
      DioExceptionType.cancel => 'Cererea a fost anulată.',
      _ => error.response?.statusCode != null
          ? 'Eroare server (${error.response!.statusCode}).'
          : fallback,
    };
  }

  if (error is ApiException) {
    return error.message;
  }

  return fallback;
}

String? _extractErrorMessage(Object? data) {
  if (data == null) return null;
  if (data is Map) {
    final raw = data['error'];
    if (raw is String && raw.trim().isNotEmpty) {
      return raw.trim();
    }
    return null;
  }
  if (data is String && data.trim().isNotEmpty) {
    try {
      final decoded = jsonDecode(data);
      if (decoded is Map) {
        final raw = decoded['error'];
        if (raw is String && raw.trim().isNotEmpty) {
          return raw.trim();
        }
      }
    } catch (_) {
      return null;
    }
  }
  return null;
}

class ApiException implements Exception {
  const ApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

int _parseInt(Object? raw, {int fallback = 0}) {
  if (raw is int) return raw;
  if (raw is num) return raw.toInt();
  if (raw is String) {
    return int.tryParse(raw.trim()) ?? double.tryParse(raw.trim())?.toInt() ?? fallback;
  }
  return fallback;
}

double _parseDouble(Object? raw, {double fallback = 0}) {
  if (raw is num) return raw.toDouble();
  if (raw is String) return double.tryParse(raw.trim()) ?? fallback;
  return fallback;
}

bool _parseBool(Object? raw, {bool fallback = false}) {
  if (raw is bool) return raw;
  if (raw is num) return raw != 0;
  if (raw is String) {
    final lower = raw.trim().toLowerCase();
    if (lower == 'true' || lower == '1') return true;
    if (lower == 'false' || lower == '0') return false;
  }
  return fallback;
}

String? _parseNullableString(Object? raw) {
  if (raw is! String) return null;
  final trimmed = raw.trim();
  return trimmed.isEmpty ? null : trimmed;
}

Map<String, dynamic> _asMap(Object? raw) {
  if (raw is Map<String, dynamic>) return raw;
  if (raw is Map) {
    return raw.map((key, value) => MapEntry(key.toString(), value));
  }
  return const {};
}

List<Map<String, dynamic>> _asMapList(Object? raw) {
  if (raw is! List) return const [];
  return raw.whereType<Map>().map(_asMap).toList(growable: false);
}

class UserModel {
  const UserModel({
    required this.id,
    required this.username,
    required this.role,
    required this.coins,
    required this.level,
    required this.xp,
    required this.playtimeHours,
    required this.dailyClaimed,
    required this.online,
    this.clanName,
    this.vaultCount = 0,
    this.rpgClass,
    this.skillPoints = 0,
  });

  final int id;
  final String username;
  final String role;
  final int coins;
  final int level;
  final int xp;
  final double playtimeHours;
  final bool dailyClaimed;
  final bool online;
  final String? clanName;
  final int vaultCount;
  final String? rpgClass;
  final int skillPoints;

  bool get isStaff {
    final normalized = role.toLowerCase();
    return normalized == 'mod' || normalized == 'admin' || normalized == 'owner';
  }

  bool get canRunConsole {
    final normalized = role.toLowerCase();
    return normalized == 'admin' || normalized == 'owner';
  }

  double get xpProgress {
    if (xp <= 0) return 0;
    final intoLevel = xp % 1000;
    if (intoLevel == 0) return 1.0;
    return (intoLevel / 1000).clamp(0.0, 1.0);
  }

  factory UserModel.fromJson(Map<String, dynamic> json) {
    return UserModel(
      id: _parseInt(json['id']),
      username: (json['username'] as String? ?? '').trim(),
      role: (json['role'] as String? ?? 'player').trim().toLowerCase(),
      coins: _parseInt(json['coins']),
      level: _parseInt(json['level'], fallback: 1),
      xp: _parseInt(json['xp']),
      playtimeHours: _parseDouble(json['playtimeHours']),
      dailyClaimed: _parseBool(json['dailyClaimed']),
      online: _parseBool(json['online']),
      clanName: _parseNullableString(json['clanName']),
      vaultCount: _parseInt(json['vaultCount']),
      rpgClass: _parseNullableString(json['rpgClass']),
      skillPoints: _parseInt(json['skillPoints']),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'username': username,
        'role': role,
        'coins': coins,
        'level': level,
        'xp': xp,
        'playtimeHours': playtimeHours,
        'dailyClaimed': dailyClaimed,
        'online': online,
        'clanName': clanName,
        'vaultCount': vaultCount,
        'rpgClass': rpgClass,
        'skillPoints': skillPoints,
      };

  UserModel copyWith({
    int? id,
    String? username,
    String? role,
    int? coins,
    int? level,
    int? xp,
    double? playtimeHours,
    bool? dailyClaimed,
    bool? online,
    Object? clanName = _sentinel,
    int? vaultCount,
    Object? rpgClass = _sentinel,
    int? skillPoints,
  }) {
    return UserModel(
      id: id ?? this.id,
      username: username ?? this.username,
      role: role ?? this.role,
      coins: coins ?? this.coins,
      level: level ?? this.level,
      xp: xp ?? this.xp,
      playtimeHours: playtimeHours ?? this.playtimeHours,
      dailyClaimed: dailyClaimed ?? this.dailyClaimed,
      online: online ?? this.online,
      clanName: identical(clanName, _sentinel) ? this.clanName : clanName as String?,
      vaultCount: vaultCount ?? this.vaultCount,
      rpgClass: identical(rpgClass, _sentinel) ? this.rpgClass : rpgClass as String?,
      skillPoints: skillPoints ?? this.skillPoints,
    );
  }
}

const Object _sentinel = Object();

class AuthResponse {
  const AuthResponse({required this.token, required this.user});

  final String token;
  final UserModel user;

  factory AuthResponse.fromJson(Map<String, dynamic> json) {
    return AuthResponse(
      token: (json['token'] as String? ?? '').trim(),
      user: UserModel.fromJson(_asMap(json['user'])),
    );
  }
}

class ActivityItem {
  const ActivityItem({
    required this.id,
    required this.text,
    required this.createdAt,
  });

  final int id;
  final String text;
  final String createdAt;

  factory ActivityItem.fromJson(Map<String, dynamic> json) => ActivityItem(
        id: _parseInt(json['id']),
        text: (json['text'] as String? ?? '').trim(),
        createdAt: json['createdAt']?.toString() ?? '',
      );
}

class ServerInfo {
  const ServerInfo({
    required this.name,
    required this.ip,
    required this.version,
    required this.online,
    required this.playersOnline,
    required this.maxPlayers,
    required this.tps,
    required this.recentActivity,
  });

  final String name;
  final String ip;
  final String version;
  final bool online;
  final int playersOnline;
  final int maxPlayers;
  final double tps;
  final List<ActivityItem> recentActivity;

  factory ServerInfo.fromJson(Map<String, dynamic> json) => ServerInfo(
        name: (json['name'] as String? ?? 'IceLegends SMP').trim(),
        ip: (json['ip'] as String? ?? 'mc.ice4legends.com').trim(),
        version: (json['version'] as String? ?? 'Paper 26.1.2').trim(),
        online: _parseBool(json['online'], fallback: true),
        playersOnline: _parseInt(json['playersOnline']),
        maxPlayers: _parseInt(json['maxPlayers'], fallback: 100),
        tps: _parseDouble(json['tps'], fallback: 20.0),
        recentActivity:
            _asMapList(json['recentActivity']).map(ActivityItem.fromJson).toList(growable: false),
      );
}

class MarketItem {
  const MarketItem({
    required this.id,
    required this.name,
    required this.category,
    required this.rarity,
    required this.price,
    required this.seller,
    required this.isPlayerListing,
  });

  final String id;
  final String name;
  final String category;
  final String rarity;
  final int price;
  final String seller;
  final bool isPlayerListing;

  factory MarketItem.fromJson(Map<String, dynamic> json) => MarketItem(
        id: json['id']?.toString() ?? '',
        name: (json['name'] as String? ?? '').trim(),
        category: (json['category'] as String? ?? 'resources').trim().toLowerCase(),
        rarity: (json['rarity'] as String? ?? 'common').trim().toLowerCase(),
        price: _parseInt(json['price']),
        seller: (json['seller'] as String? ?? 'IceMarket').trim(),
        isPlayerListing: _parseBool(json['isPlayerListing']),
      );
}

class VaultItem {
  const VaultItem({
    required this.id,
    required this.itemName,
    required this.rarity,
    required this.quantity,
    required this.createdAt,
  });

  final int id;
  final String itemName;
  final String rarity;
  final int quantity;
  final String createdAt;

  factory VaultItem.fromJson(Map<String, dynamic> json) => VaultItem(
        id: _parseInt(json['id']),
        itemName: (json['itemName'] as String? ?? '').trim(),
        rarity: (json['rarity'] as String? ?? 'common').trim().toLowerCase(),
        quantity: _parseInt(json['quantity'], fallback: 1),
        createdAt: json['createdAt']?.toString() ?? '',
      );
}

class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.username,
    required this.role,
    required this.text,
    required this.createdAt,
  });

  final int id;
  final String username;
  final String role;
  final String text;
  final String createdAt;

  factory ChatMessage.fromJson(Map<String, dynamic> json) => ChatMessage(
        id: _parseInt(json['id']),
        username: (json['username'] as String? ?? '').trim(),
        role: (json['role'] as String? ?? 'player').trim().toLowerCase(),
        text: (json['text'] as String? ?? '').trim(),
        createdAt: json['createdAt']?.toString() ?? '',
      );
}

class ClanItem {
  const ClanItem({
    required this.id,
    required this.name,
    required this.tag,
    required this.leader,
    required this.members,
    required this.level,
  });

  final int id;
  final String name;
  final String tag;
  final String leader;
  final int members;
  final int level;

  factory ClanItem.fromJson(Map<String, dynamic> json) => ClanItem(
        id: _parseInt(json['id']),
        name: (json['name'] as String? ?? '').trim(),
        tag: (json['tag'] as String? ?? '').trim().toUpperCase(),
        leader: (json['leader'] as String? ?? '').trim(),
        members: _parseInt(json['members'], fallback: 1),
        level: _parseInt(json['level'], fallback: 1),
      );
}

class BountyItem {
  const BountyItem({
    required this.id,
    required this.target,
    required this.placer,
    required this.amount,
  });

  final int id;
  final String target;
  final String placer;
  final int amount;

  factory BountyItem.fromJson(Map<String, dynamic> json) => BountyItem(
        id: _parseInt(json['id']),
        target: (json['target'] as String? ?? '').trim(),
        placer: (json['placer'] as String? ?? '').trim(),
        amount: _parseInt(json['amount']),
      );
}

class AdminPlayer {
  const AdminPlayer({
    required this.username,
    required this.role,
    required this.coins,
    required this.online,
  });

  final String username;
  final String role;
  final int coins;
  final bool online;

  factory AdminPlayer.fromJson(Map<String, dynamic> json) => AdminPlayer(
        username: (json['username'] as String? ?? '').trim(),
        role: (json['role'] as String? ?? 'player').trim().toLowerCase(),
        coins: _parseInt(json['coins']),
        online: _parseBool(json['online']),
      );
}

class AdminStats {
  const AdminStats({
    required this.totalUsers,
    required this.totalCoins,
    required this.tps,
    required this.rconConnected,
    required this.players,
  });

  final int totalUsers;
  final int totalCoins;
  final double tps;
  final bool rconConnected;
  final List<AdminPlayer> players;

  factory AdminStats.fromJson(Map<String, dynamic> json) => AdminStats(
        totalUsers: _parseInt(json['totalUsers']),
        totalCoins: _parseInt(json['totalCoins']),
        tps: _parseDouble(json['tps'], fallback: 20.0),
        rconConnected: _parseBool(json['rconConnected']),
        players:
            _asMapList(json['players']).map(AdminPlayer.fromJson).toList(growable: false),
      );
}

class RpgStats {
  const RpgStats({
    required this.health,
    required this.defense,
    required this.strength,
    required this.critChance,
    required this.critDamage,
    required this.intelligence,
    required this.speed,
  });

  final int health;
  final int defense;
  final int strength;
  final int critChance;
  final int critDamage;
  final int intelligence;
  final int speed;

  factory RpgStats.fromJson(Map<String, dynamic> json) => RpgStats(
        health: _parseInt(json['health'], fallback: 100),
        defense: _parseInt(json['defense'], fallback: 20),
        strength: _parseInt(json['strength'], fallback: 15),
        critChance: _parseInt(json['critChance'], fallback: 15),
        critDamage: _parseInt(json['critDamage'], fallback: 50),
        intelligence: _parseInt(json['intelligence'], fallback: 100),
        speed: _parseInt(json['speed'], fallback: 100),
      );
}

class RpgAbility {
  const RpgAbility({
    required this.id,
    required this.name,
    required this.kind,
    required this.description,
    this.rank = 1,
    this.maxRank = 5,
  });

  final String id;
  final String name;
  final String kind;
  final String description;
  final int rank;
  final int maxRank;

  bool get isPassive => kind.toLowerCase() == 'passive';
  bool get isMaxRank => rank >= maxRank;

  RpgAbility copyWith({int? rank}) => RpgAbility(
        id: id,
        name: name,
        kind: kind,
        description: description,
        rank: rank ?? this.rank,
        maxRank: maxRank,
      );

  factory RpgAbility.fromJson(Map<String, dynamic> json) => RpgAbility(
        id: json['id']?.toString() ?? '',
        name: (json['name'] as String? ?? '').trim(),
        kind: (json['kind'] ?? json['type'] ?? 'Active').toString().trim(),
        description: (json['description'] as String? ?? '').trim(),
        rank: _parseInt(json['rank'], fallback: 1),
        maxRank: _parseInt(json['maxRank'], fallback: 5),
      );
}

class RpgClassDef {
  const RpgClassDef({
    required this.id,
    required this.name,
    required this.role,
    required this.summary,
    required this.abilities,
  });

  final String id;
  final String name;
  final String role;
  final String summary;
  final List<RpgAbility> abilities;

  RpgClassDef withRanks(Map<String, int> ranks) {
    return RpgClassDef(
      id: id,
      name: name,
      role: role,
      summary: summary,
      abilities: abilities
          .map((a) => ranks.containsKey(a.id) ? a.copyWith(rank: ranks[a.id]) : a)
          .toList(growable: false),
    );
  }
}

class RpgCollection {
  const RpgCollection({
    required this.id,
    required this.name,
    required this.level,
    required this.maxLevel,
    required this.current,
    required this.target,
    required this.bonus,
  });

  final String id;
  final String name;
  final int level;
  final int maxLevel;
  final int current;
  final int target;
  final String bonus;

  double get progress {
    if (target <= 0) return 0;
    return (current / target).clamp(0.0, 1.0);
  }

  factory RpgCollection.fromJson(Map<String, dynamic> json) {
    final target = _parseInt(json['target'], fallback: 100);
    final rawProgress = json['progress'];
    final current = json.containsKey('current')
        ? _parseInt(json['current'])
        : (rawProgress is num ? (rawProgress.clamp(0, 1) * target).round() : 0);

    return RpgCollection(
      id: json['id']?.toString() ?? '',
      name: (json['name'] as String? ?? '').trim(),
      level: _parseInt(json['level'], fallback: 1),
      maxLevel: _parseInt(json['maxLevel'], fallback: 10),
      current: current,
      target: target,
      bonus: (json['bonus'] as String? ?? '').trim(),
    );
  }
}

class RpgDungeon {
  const RpgDungeon({
    required this.id,
    required this.name,
    required this.tier,
    required this.minLevel,
    required this.partySize,
    required this.boss,
    required this.reward,
    this.bestGrade,
  });

  final String id;
  final String name;
  final String tier;
  final int minLevel;
  final String partySize;
  final String boss;
  final String reward;
  final String? bestGrade;

  factory RpgDungeon.fromJson(Map<String, dynamic> json) => RpgDungeon(
        id: json['id']?.toString() ?? '',
        name: (json['name'] as String? ?? '').trim(),
        tier: (json['tier'] as String? ?? 'I').trim(),
        minLevel: _parseInt(json['minLevel'], fallback: 1),
        partySize: (json['partySize'] ?? json['players'] ?? '1–4').toString().trim(),
        boss: (json['boss'] as String? ?? '').trim(),
        reward: (json['reward'] as String? ?? '').trim(),
        bestGrade: _parseNullableString(json['bestGrade']),
      );
}

class RpgProfile {
  const RpgProfile({
    required this.rpgClass,
    required this.skillPoints,
    required this.stats,
    required this.abilityRanks,
    required this.collections,
    required this.dungeons,
  });

  final String? rpgClass;
  final int skillPoints;
  final RpgStats stats;
  final Map<String, int> abilityRanks;
  final List<RpgCollection> collections;
  final List<RpgDungeon> dungeons;

  factory RpgProfile.fromJson(Map<String, dynamic> raw) {
    final json = raw.containsKey('profile') && raw['profile'] is Map
        ? _asMap(raw['profile'])
        : raw;

    final ranks = <String, int>{};
    final rawRanks = json['abilityRanks'];
    if (rawRanks is Map) {
      rawRanks.forEach((key, value) {
        ranks[key.toString()] = _parseInt(value, fallback: 1);
      });
    }
    final rawAbilities = json['abilities'];
    if (rawAbilities is Map) {
      rawAbilities.forEach((key, value) {
        ranks[key.toString()] = _parseInt(value, fallback: 1);
      });
    } else if (rawAbilities is List) {
      for (final item in _asMapList(rawAbilities)) {
        final id = item['id']?.toString();
        if (id != null && id.isNotEmpty) {
          ranks[id] = _parseInt(item['rank'], fallback: 1);
        }
      }
    }

    final parsedCollections = _asMapList(json['collections'])
        .map(RpgCollection.fromJson)
        .toList(growable: false);
    final parsedDungeons = _asMapList(json['dungeons'])
        .map(RpgDungeon.fromJson)
        .toList(growable: false);

    return RpgProfile(
      rpgClass: _parseNullableString(json['rpgClass']),
      skillPoints: _parseInt(json['skillPoints']),
      stats: json['stats'] is Map
          ? RpgStats.fromJson(_asMap(json['stats']))
          : const RpgStats(
              health: 100,
              defense: 20,
              strength: 15,
              critChance: 15,
              critDamage: 50,
              intelligence: 100,
              speed: 100,
            ),
      abilityRanks: ranks,
      collections:
          parsedCollections.isNotEmpty ? parsedCollections : RpgCatalog.collections,
      dungeons: parsedDungeons.isNotEmpty ? parsedDungeons : RpgCatalog.dungeons,
    );
  }
}

class DailyClaimResult {
  const DailyClaimResult({required this.reward, required this.user});
  final int reward;
  final UserModel user;
}

class MarketBuyResult {
  const MarketBuyResult({required this.spent, required this.user});
  final int spent;
  final UserModel user;
}

class VaultClaimResult {
  const VaultClaimResult({required this.claimed, required this.user});
  final int claimed;
  final UserModel user;
}

class ClanCreateResult {
  const ClanCreateResult({required this.clan, required this.user});
  final ClanItem clan;
  final UserModel user;
}

class BountyCreateResult {
  const BountyCreateResult({required this.bounty, required this.user});
  final BountyItem bounty;
  final UserModel user;
}

class DungeonEnterResult {
  const DungeonEnterResult({
    required this.message,
    this.grade,
    this.reward,
    this.user,
  });

  final String message;
  final String? grade;
  final String? reward;
  final UserModel? user;

  factory DungeonEnterResult.fromJson(Map<String, dynamic> json) {
    final userMap = json['user'];
    return DungeonEnterResult(
      message: (json['message'] as String?)?.trim().isNotEmpty == true
          ? (json['message'] as String).trim()
          : 'Expediție inițiată în dungeon.',
      grade: _parseNullableString(json['grade']),
      reward: json['reward']?.toString(),
      user: userMap is Map ? UserModel.fromJson(_asMap(userMap)) : null,
    );
  }
}

abstract final class RpgCatalog {
  static const List<RpgClassDef> classes = [
    RpgClassDef(
      id: 'warden',
      name: 'Glacial Warden',
      role: 'Tank / Control',
      summary: 'Scut al echipei cu control AoE și reducere masivă de damage.',
      abilities: [
        RpgAbility(
          id: 'frost_bulwark',
          name: 'Frost Bulwark',
          kind: 'Active',
          description: 'Scut de gheață care reduce damage-ul primit cu 45%.',
        ),
        RpgAbility(
          id: 'permafrost_slam',
          name: 'Permafrost Slam',
          kind: 'Active',
          description: 'Impact AoE cu încetinire și knockback pe inamici.',
        ),
        RpgAbility(
          id: 'glacial_taunt',
          name: 'Glacial Taunt',
          kind: 'Active',
          description: 'Atrage aggro-ul boss-ului și protejează aliații.',
        ),
        RpgAbility(
          id: 'cryo_aegis',
          name: 'Cryo Aegis',
          kind: 'Passive',
          description: '+15% Defense atunci când lupți lângă aliați.',
        ),
      ],
    ),
    RpgClassDef(
      id: 'berserker',
      name: 'Ember Berserker',
      role: 'Melee Burst DPS',
      summary: 'Burst exploziv în luptă corp la corp și execuție la HP scăzut.',
      abilities: [
        RpgAbility(
          id: 'molten_cleave',
          name: 'Molten Cleave',
          kind: 'Active',
          description: 'Lovitură în con de foc cu damage amplificat.',
        ),
        RpgAbility(
          id: 'bloodlust_surge',
          name: 'Bloodlust Surge',
          kind: 'Active',
          description: '+30% Strength timp de 8 secunde.',
        ),
        RpgAbility(
          id: 'ash_leap',
          name: 'Ash Leap',
          kind: 'Active',
          description: 'Salt rapid cu undă explozivă la aterizare.',
        ),
        RpgAbility(
          id: 'inferno_execution',
          name: 'Inferno Execution',
          kind: 'Passive',
          description: '+25% damage asupra țintelor sub 35% HP.',
        ),
      ],
    ),
    RpgClassDef(
      id: 'mage',
      name: 'Frostweaver Mage',
      role: 'Arcane AoE / Mana',
      summary: 'Magie glacială pe suprafață extinsă cu scaling din Intelligence.',
      abilities: [
        RpgAbility(
          id: 'ice_lance',
          name: 'Ice Lance',
          kind: 'Active',
          description: 'Proiectil perforant cu scaling ridicat din Mana.',
        ),
        RpgAbility(
          id: 'blizzard_nova',
          name: 'Blizzard Nova',
          kind: 'Active',
          description: 'Furtună arctică AoE timp de 5 secunde.',
        ),
        RpgAbility(
          id: 'blink_step',
          name: 'Blink Step',
          kind: 'Active',
          description: 'Teleport instant de 8 blocuri înainte.',
        ),
        RpgAbility(
          id: 'arcane_tempest',
          name: 'Arcane Tempest',
          kind: 'Passive',
          description: '+20% regenerare de Mana în combat.',
        ),
      ],
    ),
    RpgClassDef(
      id: 'ranger',
      name: 'Shadow Ranger',
      role: 'Ranged Crit / Mobility',
      summary: 'Mobilitate extremă și lovituri critice precise la distanță.',
      abilities: [
        RpgAbility(
          id: 'piercing_volley',
          name: 'Piercing Volley',
          kind: 'Active',
          description: 'Trage 3 săgeți instant care străpung armura.',
        ),
        RpgAbility(
          id: 'frost_trap',
          name: 'Frost Trap',
          kind: 'Active',
          description: 'Capcană de gheață care imobilizează inamicii.',
        ),
        RpgAbility(
          id: 'wind_dash',
          name: 'Wind Dash',
          kind: 'Active',
          description: 'Eschivă rapidă urmată de bonus temporar la Speed.',
        ),
        RpgAbility(
          id: 'phantom_arrow',
          name: 'Phantom Arrow',
          kind: 'Passive',
          description: '+18% Crit Chance la atacuri de la distanță.',
        ),
      ],
    ),
    RpgClassDef(
      id: 'alchemist',
      name: 'Nordic Alchemist',
      role: 'Support / Magic Find',
      summary: 'Vindecare pentru party, debuff-uri și șanse sporite de drop rar.',
      abilities: [
        RpgAbility(
          id: 'healing_elixir',
          name: 'Healing Elixir',
          kind: 'Active',
          description: 'Vindecă întreaga echipă într-o zonă AoE.',
        ),
        RpgAbility(
          id: 'midas_brew',
          name: 'Midas Brew',
          kind: 'Active',
          description: '+35% coins și drop-uri timp de 20 secunde.',
        ),
        RpgAbility(
          id: 'frost_vial',
          name: 'Frost Vial',
          kind: 'Active',
          description: 'Slăbește armura boss-ului și amplifică damage-ul primit.',
        ),
        RpgAbility(
          id: 'philosophers_aura',
          name: "Philosopher's Aura",
          kind: 'Passive',
          description: '+15% șansă de drop rar din mobi și dungeons.',
        ),
      ],
    ),
  ];

  static const List<RpgCollection> collections = [
    RpgCollection(
      id: 'mining',
      name: 'Minerit',
      level: 1,
      maxLevel: 10,
      current: 0,
      target: 500,
      bonus: '+Defense & rețete Criolit',
    ),
    RpgCollection(
      id: 'combat',
      name: 'Combat',
      level: 1,
      maxLevel: 10,
      current: 0,
      target: 500,
      bonus: '+Strength & arme custom',
    ),
    RpgCollection(
      id: 'farming',
      name: 'Agricultură',
      level: 1,
      maxLevel: 10,
      current: 0,
      target: 400,
      bonus: '+Health & elixire nordice',
    ),
    RpgCollection(
      id: 'exploration',
      name: 'Explorare',
      level: 1,
      maxLevel: 10,
      current: 0,
      target: 300,
      bonus: '+Speed & acces zone noi',
    ),
    RpgCollection(
      id: 'relics',
      name: 'Relicve de Gheață',
      level: 1,
      maxLevel: 10,
      current: 0,
      target: 150,
      bonus: '+Mana & reducere taxe Piață',
    ),
  ];

  static const List<RpgDungeon> dungeons = [
    RpgDungeon(
      id: 'frozen_crypt',
      name: 'Cripta Înghețată',
      tier: 'Dungeon I',
      minLevel: 10,
      partySize: '1–4',
      boss: 'Gardianul Criolit',
      reward: 'Gear Rar · Seif /claim',
    ),
    RpgDungeon(
      id: 'ash_forge',
      name: 'Forja Cenușii',
      tier: 'Dungeon II',
      minLevel: 25,
      partySize: '1–4',
      boss: 'Fierarul Vulcanic',
      reward: 'Relicve Epice · Lingouri',
    ),
    RpgDungeon(
      id: 'polar_void',
      name: 'Sanctuarul Vidului',
      tier: 'Dungeon III',
      minLevel: 40,
      partySize: '2–4',
      boss: 'Arhonul Vidului Polar',
      reward: 'Gear Legendar · Tokeni',
    ),
    RpgDungeon(
      id: 'polar_colossus',
      name: 'Colosul Polar',
      tier: 'World Boss',
      minLevel: 45,
      partySize: 'Raid',
      boss: 'Colosul Polar',
      reward: 'Drop Mythic · Cufăr Global',
    ),
  ];

  static RpgClassDef? byId(String? id) {
    if (id == null) return null;
    final normalized = id.trim().toLowerCase();
    for (final cls in classes) {
      if (cls.id == normalized) return cls;
    }
    return null;
  }
}

class TokenStore {
  TokenStore([FlutterSecureStorage? storage])
      : _storage = storage ??
            const FlutterSecureStorage(
              iOptions: IOSOptions(
                accessibility: KeychainAccessibility.first_unlock,
              ),
            );

  final FlutterSecureStorage _storage;

  Future<String?> read() async {
    final token = await _storage.read(key: _tokenKey);
    if (token == null || token.trim().isEmpty) return null;
    return token.trim();
  }

  Future<void> write(String token) {
    return _storage.write(key: _tokenKey, value: token.trim());
  }

  Future<void> clear() {
    return _storage.delete(key: _tokenKey);
  }
}

Uri buildWebSocketUri(String token, {String baseUrl = apiBaseUrl}) {
  final base = Uri.parse(baseUrl);
  final wsScheme = base.scheme == 'https' ? 'wss' : 'ws';
  return base.replace(
    scheme: wsScheme,
    path: '/ws',
    queryParameters: {'token': token},
  );
}

class IceLegendsApi {
  IceLegendsApi({
    required this.tokenStore,
    String baseUrl = apiBaseUrl,
    Dio? dio,
  }) : _dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: baseUrl,
                connectTimeout: const Duration(seconds: 10),
                receiveTimeout: const Duration(seconds: 15),
                sendTimeout: const Duration(seconds: 10),
                headers: const {'Accept': 'application/json'},
              ),
            ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final skipAuth = options.extra['skipAuth'] == true;
          if (!skipAuth) {
            final token = await tokenStore.read();
            if (token != null) {
              options.headers['Authorization'] = 'Bearer $token';
            }
          }
          handler.next(options);
        },
        onError: (error, handler) {
          final skipAuth = error.requestOptions.extra['skipAuth'] == true;
          if (error.response?.statusCode == 401 && !skipAuth) {
            onUnauthorized?.call();
          }
          handler.next(error);
        },
      ),
    );
  }

  final TokenStore tokenStore;
  final Dio _dio;
  void Function()? onUnauthorized;

  Future<AuthResponse> login(String username, String password) async {
    final res = await _dio.post<dynamic>(
      '/api/auth/login',
      data: {'username': username.trim(), 'password': password},
      options: Options(extra: const {'skipAuth': true}),
    );
    return AuthResponse.fromJson(_asMap(res.data));
  }

  Future<AuthResponse> register(String username, String password) async {
    final res = await _dio.post<dynamic>(
      '/api/auth/register',
      data: {'username': username.trim(), 'password': password},
      options: Options(extra: const {'skipAuth': true}),
    );
    return AuthResponse.fromJson(_asMap(res.data));
  }

  Future<UserModel> me() async {
    final res = await _dio.get<dynamic>('/api/me');
    final map = _asMap(res.data);
    return UserModel.fromJson(_asMap(map['user']));
  }

  Future<ServerInfo> server() async {
    final res = await _dio.get<dynamic>('/api/server');
    return ServerInfo.fromJson(_asMap(res.data));
  }

  Future<DailyClaimResult> claimDaily() async {
    final res = await _dio.post<dynamic>('/api/daily', data: const {});
    final map = _asMap(res.data);
    return DailyClaimResult(
      reward: _parseInt(map['reward'], fallback: 500),
      user: UserModel.fromJson(_asMap(map['user'])),
    );
  }

  Future<RpgProfile> rpgProfile() async {
    final res = await _dio.get<dynamic>('/api/rpg/profile');
    return RpgProfile.fromJson(_asMap(res.data));
  }

  Future<UserModel?> selectRpgClass(String rpgClass) async {
    final res = await _dio.post<dynamic>(
      '/api/rpg/class',
      data: {'rpgClass': rpgClass},
    );
    final map = _asMap(res.data);
    return map['user'] is Map ? UserModel.fromJson(_asMap(map['user'])) : null;
  }

  Future<UserModel?> upgradeAbility(String abilityId) async {
    final res = await _dio.post<dynamic>(
      '/api/rpg/abilities/upgrade',
      data: {'abilityId': abilityId},
    );
    final map = _asMap(res.data);
    return map['user'] is Map ? UserModel.fromJson(_asMap(map['user'])) : null;
  }

  Future<DungeonEnterResult> enterDungeon(String dungeonId) async {
    final res = await _dio.post<dynamic>(
      '/api/rpg/dungeons/enter',
      data: {'dungeonId': dungeonId},
    );
    return DungeonEnterResult.fromJson(_asMap(res.data));
  }

  Future<List<MarketItem>> market() async {
    final res = await _dio.get<dynamic>('/api/market');
    final map = _asMap(res.data);
    return _asMapList(map['items']).map(MarketItem.fromJson).toList(growable: false);
  }

  Future<MarketBuyResult> buyMarketItem(String itemId, {int quantity = 1}) async {
    final res = await _dio.post<dynamic>(
      '/api/market/buy',
      data: {'itemId': itemId, 'quantity': quantity},
    );
    final map = _asMap(res.data);
    return MarketBuyResult(
      spent: _parseInt(map['spent']),
      user: UserModel.fromJson(_asMap(map['user'])),
    );
  }

  Future<List<VaultItem>> vault() async {
    final res = await _dio.get<dynamic>('/api/vault');
    final map = _asMap(res.data);
    return _asMapList(map['items']).map(VaultItem.fromJson).toList(growable: false);
  }

  Future<VaultClaimResult> claimVault() async {
    final res = await _dio.post<dynamic>('/api/vault/claim', data: const {});
    final map = _asMap(res.data);
    return VaultClaimResult(
      claimed: _parseInt(map['claimed']),
      user: UserModel.fromJson(_asMap(map['user'])),
    );
  }

  Future<List<ChatMessage>> chat() async {
    final res = await _dio.get<dynamic>('/api/chat');
    final map = _asMap(res.data);
    return _asMapList(map['messages'])
        .map(ChatMessage.fromJson)
        .toList(growable: false);
  }

  Future<ChatMessage> sendChat(String text) async {
    final res = await _dio.post<dynamic>(
      '/api/chat',
      data: {'text': text.trim()},
    );
    final map = _asMap(res.data);
    return ChatMessage.fromJson(_asMap(map['message']));
  }

  Future<List<ClanItem>> clans() async {
    final res = await _dio.get<dynamic>('/api/clans');
    final map = _asMap(res.data);
    return _asMapList(map['clans']).map(ClanItem.fromJson).toList(growable: false);
  }

  Future<ClanCreateResult> createClan(String name, String tag) async {
    final res = await _dio.post<dynamic>(
      '/api/clans',
      data: {'name': name.trim(), 'tag': tag.trim().toUpperCase()},
    );
    final map = _asMap(res.data);
    return ClanCreateResult(
      clan: ClanItem.fromJson(_asMap(map['clan'])),
      user: UserModel.fromJson(_asMap(map['user'])),
    );
  }

  Future<List<BountyItem>> bounties() async {
    final res = await _dio.get<dynamic>('/api/bounties');
    final map = _asMap(res.data);
    return _asMapList(map['bounties'])
        .map(BountyItem.fromJson)
        .toList(growable: false);
  }

  Future<BountyCreateResult> createBounty(String target, int amount) async {
    final res = await _dio.post<dynamic>(
      '/api/bounties',
      data: {'target': target.trim(), 'amount': amount},
    );
    final map = _asMap(res.data);
    return BountyCreateResult(
      bounty: BountyItem.fromJson(_asMap(map['bounty'])),
      user: UserModel.fromJson(_asMap(map['user'])),
    );
  }

  Future<AdminStats> adminStats() async {
    final res = await _dio.get<dynamic>('/api/admin/stats');
    return AdminStats.fromJson(_asMap(res.data));
  }

  Future<void> adminBroadcast(String message) async {
    await _dio.post<dynamic>(
      '/api/admin/broadcast',
      data: {'message': message.trim()},
    );
  }

  Future<String> adminConsole(String command) async {
    final res = await _dio.post<dynamic>(
      '/api/admin/console',
      data: {'command': command.trim()},
    );
    final map = _asMap(res.data);
    return (map['output'] as String?) ?? '';
  }
}

final tokenStoreProvider = Provider<TokenStore>((ref) => TokenStore());

final apiProvider = Provider<IceLegendsApi>((ref) {
  return IceLegendsApi(tokenStore: ref.watch(tokenStoreProvider));
});

final selectedTabProvider = StateProvider<int>((ref) => 0);

final vaultSheetRequestProvider = StateProvider<int>((ref) => 0);

final sessionExpiredBannerProvider = StateProvider<String?>((ref) => null);
