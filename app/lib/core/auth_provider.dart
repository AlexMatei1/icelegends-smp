import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'api.dart';

final authTokenProvider = StateProvider<String?>((ref) => null);

class AuthNotifier extends AsyncNotifier<UserModel?> {
  bool _handlingUnauthorized = false;

  @override
  Future<UserModel?> build() async {
    final api = ref.read(apiProvider);
    final tokenStore = ref.read(tokenStoreProvider);

    api.onUnauthorized = () {
      if (_handlingUnauthorized) return;
      _handlingUnauthorized = true;
      unawaited(_expireSession());
    };

    ref.onDispose(() {
      api.onUnauthorized = null;
    });

    final token = await tokenStore.read();
    if (token == null) {
      ref.read(authTokenProvider.notifier).state = null;
      return null;
    }

    try {
      final user = await api.me();
      ref.read(authTokenProvider.notifier).state = token;
      return user;
    } catch (_) {
      await tokenStore.clear();
      ref.read(authTokenProvider.notifier).state = null;
      return null;
    }
  }

  Future<void> _expireSession() async {
    try {
      final hadUser = state.valueOrNull != null;
      await ref.read(tokenStoreProvider).clear();
      ref.read(authTokenProvider.notifier).state = null;
      ref.read(selectedTabProvider.notifier).state = 0;
      if (hadUser) {
        ref.read(sessionExpiredBannerProvider.notifier).state =
            'Sesiunea a expirat. Autentifică-te din nou.';
      }
      state = const AsyncData(null);
    } finally {
      _handlingUnauthorized = false;
    }
  }

  Future<void> login(String username, String password) async {
    final api = ref.read(apiProvider);
    final tokenStore = ref.read(tokenStoreProvider);

    final auth = await api.login(username, password);
    await tokenStore.write(auth.token);
    ref.read(authTokenProvider.notifier).state = auth.token;
    ref.read(sessionExpiredBannerProvider.notifier).state = null;
    ref.read(selectedTabProvider.notifier).state = 0;
    state = AsyncData(auth.user);
  }

  Future<void> register(String username, String password) async {
    final api = ref.read(apiProvider);
    final tokenStore = ref.read(tokenStoreProvider);

    final auth = await api.register(username, password);
    await tokenStore.write(auth.token);
    ref.read(authTokenProvider.notifier).state = auth.token;
    ref.read(sessionExpiredBannerProvider.notifier).state = null;
    ref.read(selectedTabProvider.notifier).state = 0;
    state = AsyncData(auth.user);
  }

  Future<UserModel?> refreshMe() async {
    final api = ref.read(apiProvider);
    try {
      final user = await api.me();
      state = AsyncData(user);
      return user;
    } catch (_) {
      return state.valueOrNull;
    }
  }

  void updateUser(UserModel user) {
    state = AsyncData(user);
  }

  Future<void> logout() async {
    await ref.read(tokenStoreProvider).clear();
    ref.read(authTokenProvider.notifier).state = null;
    ref.read(selectedTabProvider.notifier).state = 0;
    ref.read(sessionExpiredBannerProvider.notifier).state = null;
    state = const AsyncData(null);
  }
}

final authProvider = AsyncNotifierProvider<AuthNotifier, UserModel?>(
  AuthNotifier.new,
);
