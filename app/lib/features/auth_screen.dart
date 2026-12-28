import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/auth_provider.dart';
import '../core/theme.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

enum _AuthMode { login, register }

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _usernameController = TextEditingController();
  final _passwordController = TextEditingController();

  _AuthMode _mode = _AuthMode.login;
  bool _obscurePassword = true;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final banner = ref.read(sessionExpiredBannerProvider);
    if (banner != null) {
      _error = banner;
    }
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final username = _usernameController.text.trim();
    final password = _passwordController.text;

    if (username.isEmpty || password.isEmpty) {
      setState(() => _error = 'Completează numele Minecraft și parola.');
      HapticFeedback.lightImpact();
      return;
    }

    if (_mode == _AuthMode.register && password.length < 6) {
      setState(() => _error = 'Parola trebuie să aibă cel puțin 6 caractere.');
      HapticFeedback.lightImpact();
      return;
    }

    FocusScope.of(context).unfocus();
    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final notifier = ref.read(authProvider.notifier);
      if (_mode == _AuthMode.login) {
        await notifier.login(username, password);
      } else {
        await notifier.register(username, password);
      }
      HapticFeedback.selectionClick();
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      setState(() => _error = extractError(err));
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  void _fillDemoAdmin() {
    HapticFeedback.selectionClick();
    setState(() {
      _mode = _AuthMode.login;
      _usernameController.text = 'Admin';
      _passwordController.text = 'IceLegends2026!';
      _error = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LunarColors.base,
      body: Stack(
        children: [
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: const Alignment(0, -0.75),
                  radius: 0.95,
                  colors: [
                    LunarColors.ice.withValues(alpha: 0.09),
                    LunarColors.base.withValues(alpha: 0.0),
                  ],
                ),
              ),
            ),
          ),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 28),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 400),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const LunarBrandMark(size: 56),
                      const SizedBox(height: 18),
                      Text(
                        'ICELEGENDS SMP',
                        textAlign: TextAlign.center,
                        style: LunarTheme.display(
                          size: 26,
                          weight: FontWeight.w700,
                          letterSpacing: -0.6,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'iPhone Companion · RPG Edition',
                        textAlign: TextAlign.center,
                        style: LunarTheme.body(
                          size: 13,
                          color: LunarColors.textMuted,
                        ),
                      ),
                      const SizedBox(height: 28),
                      LunarCard(
                        padding: const EdgeInsets.all(22),
                        radius: 20,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            SizedBox(
                              width: double.infinity,
                              child: CupertinoSlidingSegmentedControl<_AuthMode>(
                                backgroundColor: LunarColors.base,
                                thumbColor: LunarColors.elevated,
                                groupValue: _mode,
                                padding: const EdgeInsets.all(4),
                                children: {
                                  _AuthMode.login: Padding(
                                    padding: const EdgeInsets.symmetric(vertical: 8),
                                    child: Text(
                                      'Autentificare',
                                      style: LunarTheme.body(
                                        size: 12,
                                        weight: FontWeight.w600,
                                        color: _mode == _AuthMode.login
                                            ? LunarColors.textPrimary
                                            : LunarColors.textMuted,
                                      ),
                                    ),
                                  ),
                                  _AuthMode.register: Padding(
                                    padding: const EdgeInsets.symmetric(vertical: 8),
                                    child: Text(
                                      'Înregistrare',
                                      style: LunarTheme.body(
                                        size: 12,
                                        weight: FontWeight.w600,
                                        color: _mode == _AuthMode.register
                                            ? LunarColors.textPrimary
                                            : LunarColors.textMuted,
                                      ),
                                    ),
                                  ),
                                },
                                onValueChanged: (value) {
                                  if (value == null) return;
                                  HapticFeedback.selectionClick();
                                  setState(() {
                                    _mode = value;
                                    _error = null;
                                  });
                                },
                              ),
                            ),
                            const SizedBox(height: 20),
                            Text(
                              'Nume Minecraft',
                              style: LunarTheme.body(
                                size: 12,
                                weight: FontWeight.w500,
                                color: LunarColors.textMuted,
                              ),
                            ),
                            const SizedBox(height: 7),
                            LunarInput(
                              controller: _usernameController,
                              placeholder: 'ex. Admin',
                              prefixIcon: CupertinoIcons.person,
                              textInputAction: TextInputAction.next,
                              maxLength: 32,
                            ),
                            const SizedBox(height: 15),
                            Text(
                              'Parolă',
                              style: LunarTheme.body(
                                size: 12,
                                weight: FontWeight.w500,
                                color: LunarColors.textMuted,
                              ),
                            ),
                            const SizedBox(height: 7),
                            LunarInput(
                              controller: _passwordController,
                              placeholder: '••••••••',
                              prefixIcon: CupertinoIcons.lock,
                              obscureText: _obscurePassword,
                              textInputAction: TextInputAction.done,
                              maxLength: 128,
                              onSubmitted: (_) => _submit(),
                              suffix: GestureDetector(
                                onTap: () => setState(
                                  () => _obscurePassword = !_obscurePassword,
                                ),
                                behavior: HitTestBehavior.opaque,
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 12),
                                  child: Icon(
                                    _obscurePassword
                                        ? CupertinoIcons.eye
                                        : CupertinoIcons.eye_slash,
                                    size: 17,
                                    color: LunarColors.textSubtle,
                                  ),
                                ),
                              ),
                            ),
                            if (_error != null) ...[
                              const SizedBox(height: 14),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 10,
                                ),
                                decoration: BoxDecoration(
                                  color: LunarColors.dangerSolid
                                      .withValues(alpha: 0.10),
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: LunarColors.dangerSolid
                                        .withValues(alpha: 0.25),
                                  ),
                                ),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Icon(
                                      CupertinoIcons.exclamationmark_circle,
                                      size: 15,
                                      color: LunarColors.danger,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        _error!,
                                        style: LunarTheme.body(
                                          size: 12,
                                          color: const Color(0xFFFECACA),
                                          height: 1.35,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                            const SizedBox(height: 18),
                            LunarButton(
                              label: _mode == _AuthMode.login
                                  ? 'Intră în aplicație'
                                  : 'Creează cont',
                              expand: true,
                              height: 46,
                              fontSize: 14,
                              loading: _submitting,
                              onPressed: _submit,
                            ),
                            if (_mode == _AuthMode.login) ...[
                              const SizedBox(height: 12),
                              GestureDetector(
                                onTap: _fillDemoAdmin,
                                behavior: HitTestBehavior.opaque,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 8,
                                  ),
                                  decoration: BoxDecoration(
                                    color: LunarColors.base,
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(color: LunarColors.border),
                                  ),
                                  child: Row(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      const Icon(
                                        CupertinoIcons.sparkles,
                                        size: 13,
                                        color: LunarColors.ice,
                                      ),
                                      const SizedBox(width: 7),
                                      Text(
                                        'Completează contul demo: Admin',
                                        style: LunarTheme.body(
                                          size: 11.5,
                                          weight: FontWeight.w500,
                                          color: LunarColors.textMuted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 22),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Container(
                            width: 6,
                            height: 6,
                            decoration: const BoxDecoration(
                              color: LunarColors.online,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            'mc.ice4legends.com',
                            style: LunarTheme.mono(
                              size: 12,
                              color: LunarColors.textMuted,
                            ),
                          ),
                          Text(
                            '  ·  Paper 26.1.2',
                            style: LunarTheme.body(
                              size: 12,
                              color: LunarColors.textSubtle,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
