import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../api/api_client.dart';
import '../theme/app_theme.dart';
import '../ws/live_ws_service.dart';

int _asInt(dynamic v, [int fallback = 0]) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? fallback;
  return fallback;
}

class UserSummary {
  final String id;
  final String username;
  final String displayName;
  final String role;
  final String? mcUuid;
  final String? avatarUrl;
  final String bio;
  final String title;
  final int level;
  final int xp;
  final int xpNext;
  final int glaci;
  final int shards;
  final int reputation;
  final String? clanId;
  final String? clanTag;
  final bool online;
  final String? mutedUntil;
  final String? bannedUntil;
  final int streakDays;
  final String? lastDailyAt;
  final String createdAt;

  const UserSummary({
    required this.id,
    required this.username,
    required this.displayName,
    required this.role,
    required this.mcUuid,
    required this.avatarUrl,
    required this.bio,
    required this.title,
    required this.level,
    required this.xp,
    required this.xpNext,
    required this.glaci,
    required this.shards,
    required this.reputation,
    required this.clanId,
    required this.clanTag,
    required this.online,
    required this.mutedUntil,
    required this.bannedUntil,
    required this.streakDays,
    required this.lastDailyAt,
    required this.createdAt,
  });

  factory UserSummary.fromJson(Map<String, dynamic> json) {
    return UserSummary(
      id: json['id']?.toString() ?? '',
      username: json['username']?.toString() ?? '',
      displayName: json['displayName']?.toString() ??
          json['username']?.toString() ??
          '',
      role: json['role']?.toString() ?? 'player',
      mcUuid: json['mcUuid']?.toString(),
      avatarUrl: json['avatarUrl']?.toString(),
      bio: json['bio']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      level: _asInt(json['level'], 1),
      xp: _asInt(json['xp'], 0),
      xpNext: _asInt(json['xpNext'], 100),
      glaci: _asInt(json['glaci'], 0),
      shards: _asInt(json['shards'], 0),
      reputation: _asInt(json['reputation'], 0),
      clanId: json['clanId']?.toString(),
      clanTag: json['clanTag']?.toString(),
      online: json['online'] == true,
      mutedUntil: json['mutedUntil']?.toString(),
      bannedUntil: json['bannedUntil']?.toString(),
      streakDays: _asInt(json['streakDays'], 0),
      lastDailyAt: json['lastDailyAt']?.toString(),
      createdAt: json['createdAt']?.toString() ?? '',
    );
  }

  UserSummary copyWith({
    int? glaci,
    int? shards,
    int? streakDays,
    String? lastDailyAt,
    String? clanId,
    String? clanTag,
    bool clearClan = false,
  }) {
    return UserSummary(
      id: id,
      username: username,
      displayName: displayName,
      role: role,
      mcUuid: mcUuid,
      avatarUrl: avatarUrl,
      bio: bio,
      title: title,
      level: level,
      xp: xp,
      xpNext: xpNext,
      glaci: glaci ?? this.glaci,
      shards: shards ?? this.shards,
      reputation: reputation,
      clanId: clearClan ? null : (clanId ?? this.clanId),
      clanTag: clearClan ? null : (clanTag ?? this.clanTag),
      online: online,
      mutedUntil: mutedUntil,
      bannedUntil: bannedUntil,
      streakDays: streakDays ?? this.streakDays,
      lastDailyAt: lastDailyAt ?? this.lastDailyAt,
      createdAt: createdAt,
    );
  }

  bool get isStaff => roleRank(role) >= 1;
  bool get isModerator => roleRank(role) >= 2;
  bool get isAdmin => roleRank(role) >= 3;
  bool get isOwner => roleRank(role) >= 4;

  double get xpProgress {
    if (xpNext <= 0) return 0;
    return (xp / xpNext).clamp(0.0, 1.0);
  }

  String get crafatarAvatarUrl {
    if (avatarUrl != null && avatarUrl!.startsWith('http')) {
      return avatarUrl!;
    }
    final uuid = (mcUuid != null && mcUuid!.isNotEmpty)
        ? mcUuid!
        : '8667ba71b85a4004af54457a9734eed7';
    return 'https://crafatar.com/avatars/$uuid?size=128&overlay';
  }

  int computeLegendPower({
    int huntsWon = 0,
    int extractorsLevelSum = 0,
    int bankTier = 1,
    int auctionsWon = 0,
  }) {
    return (level * 120) +
        (reputation * 25) +
        (streakDays * 15) +
        (huntsWon * 40) +
        (extractorsLevelSum * 30) +
        (bankTier * 150) +
        (auctionsWon * 20);
  }
}

class ElementSkill {
  final String key;
  final String name;
  final String subtitle;
  final int level;
  final int maxLevel;
  final double progress;
  final Color color;
  final IconData icon;

  const ElementSkill({
    required this.key,
    required this.name,
    required this.subtitle,
    required this.level,
    required this.maxLevel,
    required this.progress,
    required this.color,
    required this.icon,
  });

  static List<ElementSkill> buildMastery({
    required UserSummary user,
    int huntsWon = 0,
    int extractorsLevelSum = 0,
    int bankTier = 1,
    int auctionsWon = 0,
    int tradeVolume = 0,
  }) {
    final cryoLvl = (user.level ~/ 2).clamp(1, 50);
    final borealLvl = (extractorsLevelSum ~/ 2 + 1).clamp(1, 50);
    final auroraLvl = (huntsWon + 1).clamp(1, 50);
    final glacialLvl = ((bankTier * 6) + (tradeVolume ~/ 25000)).clamp(1, 50);
    final vortexLvl = ((user.reputation ~/ 3) + auctionsWon + 1).clamp(1, 50);

    return [
      ElementSkill(
        key: 'cryo',
        name: 'Cryo',
        subtitle: 'Nivel & Experiență',
        level: cryoLvl,
        maxLevel: 50,
        progress: (cryoLvl / 50).clamp(0.04, 1.0),
        color: IceColors.iceCyan,
        icon: Icons.ac_unit_rounded,
      ),
      ElementSkill(
        key: 'boreal',
        name: 'Boreal',
        subtitle: 'Extractoare Elementale',
        level: borealLvl,
        maxLevel: 50,
        progress: (borealLvl / 50).clamp(0.04, 1.0),
        color: IceColors.mint,
        icon: Icons.precision_manufacturing_rounded,
      ),
      ElementSkill(
        key: 'aurora',
        name: 'Aurora',
        subtitle: 'Vânătoare de Îngheț',
        level: auroraLvl,
        maxLevel: 50,
        progress: (auroraLvl / 50).clamp(0.04, 1.0),
        color: IceColors.auroraViolet,
        icon: Icons.auto_awesome_rounded,
      ),
      ElementSkill(
        key: 'glacial',
        name: 'Glacial',
        subtitle: 'Bancă & Piață',
        level: glacialLvl,
        maxLevel: 50,
        progress: (glacialLvl / 50).clamp(0.04, 1.0),
        color: IceColors.gold,
        icon: Icons.account_balance_rounded,
      ),
      ElementSkill(
        key: 'vortex',
        name: 'Vortex',
        subtitle: 'Reputație & Licitații',
        level: vortexLvl,
        maxLevel: 50,
        progress: (vortexLvl / 50).clamp(0.04, 1.0),
        color: IceColors.mythic,
        icon: Icons.cyclone_rounded,
      ),
    ];
  }
}

class AuthNotifier extends AsyncNotifier<UserSummary?> {
  @override
  Future<UserSummary?> build() async {
    ApiClient.instance.onUnauthorized = () {
      LiveWsService.instance.disconnect();
      state = const AsyncData(null);
    };

    await ApiClient.instance.hydrateTokens();
    final token = ApiClient.instance.accessToken;
    if (token == null || token.isEmpty) {
      return null;
    }

    try {
      final res = await ApiClient.instance.dio.get<Map<String, dynamic>>(
        '/api/me',
      );
      final userJson = res.data?['user'];
      if (userJson is Map<String, dynamic>) {
        final user = UserSummary.fromJson(userJson);
        LiveWsService.instance.connect();
        return user;
      }
      return null;
    } catch (_) {
      await ApiClient.instance.clearTokens();
      return null;
    }
  }

  Future<void> login({
    required String identifier,
    required String password,
  }) async {
    final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
      '/api/auth/login',
      data: {
        'identifier': identifier.trim(),
        'password': password,
      },
    );
    await _handleAuthResponse(res.data);
  }

  Future<void> register({
    required String username,
    required String email,
    required String password,
  }) async {
    final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
      '/api/auth/register',
      data: {
        'username': username.trim(),
        'email': email.trim(),
        'password': password,
      },
    );
    await _handleAuthResponse(res.data);
  }

  Future<void> refreshMe() async {
    try {
      final res = await ApiClient.instance.dio.get<Map<String, dynamic>>(
        '/api/me',
      );
      final userJson = res.data?['user'];
      if (userJson is Map<String, dynamic>) {
        state = AsyncData(UserSummary.fromJson(userJson));
      }
    } catch (_) {
      // Preserve current state on transient network failure.
    }
  }

  void updatePurseGlaci(int newPurseGlaci) {
    final current = state.valueOrNull;
    if (current == null) return;
    state = AsyncData(current.copyWith(glaci: newPurseGlaci));
  }

  void updateAfterCourier({
    required int purseGlaci,
    required int rewardShards,
    required int streakDays,
  }) {
    final current = state.valueOrNull;
    if (current == null) return;
    state = AsyncData(
      current.copyWith(
        glaci: purseGlaci,
        shards: current.shards + rewardShards,
        streakDays: streakDays,
        lastDailyAt: DateTime.now().toUtc().toIso8601String(),
      ),
    );
  }

  Future<void> logout() async {
    final refreshToken = ApiClient.instance.refreshToken;
    try {
      await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/auth/logout',
        data: refreshToken != null ? {'refreshToken': refreshToken} : const {},
      );
    } catch (_) {
      // Always clear local session even if server is unreachable.
    }
    LiveWsService.instance.disconnect();
    await ApiClient.instance.clearTokens();
    state = const AsyncData(null);
  }

  Future<void> _handleAuthResponse(Map<String, dynamic>? data) async {
    if (data == null) {
      throw const ApiError(
        code: 'INVALID_RESPONSE',
        message: 'Răspuns invalid de la server.',
      );
    }
    final accessToken = data['accessToken']?.toString() ?? '';
    final refreshToken = data['refreshToken']?.toString() ?? '';
    final userJson = data['user'];

    if (accessToken.isEmpty ||
        refreshToken.isEmpty ||
        userJson is! Map<String, dynamic>) {
      throw const ApiError(
        code: 'INVALID_RESPONSE',
        message: 'Datele de autentificare lipsesc.',
      );
    }

    await ApiClient.instance.saveTokens(
      accessToken: accessToken,
      refreshToken: refreshToken,
    );
    final user = UserSummary.fromJson(userJson);
    state = AsyncData(user);
    LiveWsService.instance.reconnectWithCurrentToken();
  }
}

final authProvider =
    AsyncNotifierProvider<AuthNotifier, UserSummary?>(AuthNotifier.new);
