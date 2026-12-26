import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../api/api_client.dart';

enum AuthStatus { loading, authenticated, unauthenticated }

class AuthState {
  final AuthStatus status;
  final String? username;
  final String? uuid;
  final String? role;

  const AuthState({
    required this.status,
    this.username,
    this.uuid,
    this.role,
  });

  bool get isAdmin =>
      role == 'moderator' || role == 'admin' || role == 'owner';
}

class AuthNotifier extends AsyncNotifier<AuthState> {
  @override
  Future<AuthState> build() async {
    api.onUnauthorized = forceLogout;
    final token = await api.getToken();
    if (token == null) {
      return const AuthState(status: AuthStatus.unauthenticated);
    }
    return _fetchMe();
  }

  void forceLogout() {
    if (state.valueOrNull?.status != AuthStatus.unauthenticated) {
      state = const AsyncData(AuthState(status: AuthStatus.unauthenticated));
    }
  }

  Future<AuthState> _fetchMe() async {
    try {
      final res = await api.dio.get('/api/player/me');
      final d = res.data as Map<String, dynamic>;
      return AuthState(
        status:   AuthStatus.authenticated,
        username: d['username'] as String?,
        uuid:     d['uuid'] as String?,
        role:     d['role'] as String?,
      );
    } catch (_) {
      await api.clearToken();
      return const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  Future<String?> login(String username, String password) async {
    try {
      final res = await api.dio.post('/api/player/login', data: {
        'username': username.trim(),
        'password': password,
      });
      final token = res.data['token'] as String?;
      if (token == null || token.isEmpty) {
        return 'Răspuns invalid de la server.';
      }
      await api.saveToken(token);
      final me = await _fetchMe();
      state = AsyncData(me);
      if (me.status != AuthStatus.authenticated) {
        return 'Nu s-a putut încărca profilul. Încearcă din nou.';
      }
      return null;
    } catch (e) {
      return extractApiError(e, 'Autentificare eșuată.');
    }
  }

  Future<void> logout() async {
    try { await api.dio.post('/api/player/logout'); } catch (_) {}
    await api.clearToken();
    state = const AsyncData(AuthState(status: AuthStatus.unauthenticated));
  }
}

final authProvider = AsyncNotifierProvider<AuthNotifier, AuthState>(AuthNotifier.new);
