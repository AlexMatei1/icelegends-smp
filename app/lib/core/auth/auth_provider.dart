import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../api/api_client.dart';

class ElementSkill {
  final String element;
  final int xp;
  final int level;
  const ElementSkill({required this.element, required this.xp, required this.level});

  factory ElementSkill.fromJson(Map<String, dynamic> j) => ElementSkill(
        element: j['element'] as String? ?? '',
        xp: (j['xp'] as num?)?.toInt() ?? 0,
        level: (j['level'] as num?)?.toInt() ?? 1,
      );
}

class UserSummary {
  final int id;
  final String uuid;
  final String username;
  final String role;
  final String title;
  final int coins;
  final int bankBalance;
  final int legendPower;
  final int networth;
  final int seasonLevel;
  final int dailyStreak;
  final int pendingVault;
  final double skillAverage;
  final List<ElementSkill> skills;

  const UserSummary({
    required this.id,
    required this.uuid,
    required this.username,
    required this.role,
    required this.title,
    required this.coins,
    required this.bankBalance,
    required this.legendPower,
    required this.networth,
    required this.seasonLevel,
    required this.dailyStreak,
    required this.pendingVault,
    required this.skillAverage,
    required this.skills,
  });

  bool get isStaff =>
      role == 'helper' || role == 'moderator' || role == 'admin' || role == 'owner';

  factory UserSummary.fromJson(Map<String, dynamic> j) => UserSummary(
        id: (j['id'] as num?)?.toInt() ?? 0,
        uuid: j['uuid'] as String? ?? '',
        username: j['username'] as String? ?? '',
        role: j['role'] as String? ?? 'player',
        title: j['title'] as String? ?? 'Călător al Nordului',
        coins: (j['coins'] as num?)?.toInt() ?? 0,
        bankBalance: (j['bankBalance'] as num?)?.toInt() ?? 0,
        legendPower: (j['legendPower'] as num?)?.toInt() ?? 0,
        networth: (j['networth'] as num?)?.toInt() ?? 0,
        seasonLevel: (j['seasonLevel'] as num?)?.toInt() ?? 1,
        dailyStreak: (j['dailyStreak'] as num?)?.toInt() ?? 0,
        pendingVault: (j['pendingVault'] as num?)?.toInt() ?? 0,
        skillAverage: (j['skillAverage'] as num?)?.toDouble() ?? 1.0,
        skills: ((j['skills'] as List?) ?? [])
            .map((e) => ElementSkill.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
}

class AuthNotifier extends AsyncNotifier<UserSummary?> {
  @override
  Future<UserSummary?> build() async {
    api.onUnauthorized = () {
      state = const AsyncData(null);
    };
    final token = await api.getToken();
    if (token == null) return null;
    return _fetchMe();
  }

  Future<UserSummary?> _fetchMe() async {
    try {
      final res = await api.dio.get('/api/me');
      final data = res.data as Map<String, dynamic>;
      return UserSummary.fromJson(data['user'] as Map<String, dynamic>);
    } catch (_) {
      await api.clearToken();
      return null;
    }
  }

  Future<void> refresh() async {
    final u = await _fetchMe();
    state = AsyncData(u);
  }

  Future<String?> authenticate({
    required bool isRegister,
    required String username,
    required String password,
    String? linkCode,
  }) async {
    try {
      final res = await api.dio.post(
        isRegister ? '/api/auth/register' : '/api/auth/login',
        data: {
          'username': username.trim(),
          'password': password,
          if (isRegister && linkCode != null && linkCode.trim().isNotEmpty)
            'linkCode': linkCode.trim(),
          'platform': 'ios',
          'deviceName': 'iPhone',
        },
      );
      final data = res.data as Map<String, dynamic>;
      final token = data['token'] as String?;
      if (token == null || token.isEmpty) return 'Token lipsă din răspuns.';
      await api.saveToken(token);
      state = AsyncData(UserSummary.fromJson(data['user'] as Map<String, dynamic>));
      return null;
    } catch (e) {
      return extractApiError(e, 'Autentificare eșuată.');
    }
  }

  Future<void> logout() async {
    try {
      await api.dio.post('/api/auth/logout');
    } catch (_) {}
    await api.clearToken();
    state = const AsyncData(null);
  }
}

final authProvider = AsyncNotifierProvider<AuthNotifier, UserSummary?>(AuthNotifier.new);
