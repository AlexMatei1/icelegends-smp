import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  bool _isRegister = false;
  bool _loading = false;
  String? _error;
  final _userCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _codeCtrl = TextEditingController();

  @override
  void dispose() {
    _userCtrl.dispose();
    _passCtrl.dispose();
    _codeCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final err = await ref.read(authProvider.notifier).authenticate(
          isRegister: _isRegister,
          username: _userCtrl.text,
          password: _passCtrl.text,
          linkCode: _codeCtrl.text,
        );
    if (!mounted) return;
    setState(() {
      _loading = false;
      _error = err;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IceBackground(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: IceCard(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(CupertinoIcons.snow, color: AppColors.ice, size: 44),
                    const SizedBox(height: 12),
                    Text(
                      'ICELEGENDS SMP RPG',
                      style: GoogleFonts.exo2(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                        letterSpacing: 1,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Second-Screen Companion pentru iPhone',
                      style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                    ),
                    const SizedBox(height: 20),
                    CupertinoSlidingSegmentedControl<bool>(
                      groupValue: _isRegister,
                      backgroundColor: const Color(0xFF040D1A),
                      thumbColor: AppColors.ice,
                      children: {
                        false: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                          child: Text(
                            'Login',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: !_isRegister ? AppColors.bg : AppColors.textMuted,
                            ),
                          ),
                        ),
                        true: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                          child: Text(
                            'Cont Nou',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: _isRegister ? AppColors.bg : AppColors.textMuted,
                            ),
                          ),
                        ),
                      },
                      onValueChanged: (v) => setState(() => _isRegister = v ?? false),
                    ),
                    const SizedBox(height: 18),
                    TextField(
                      controller: _userCtrl,
                      decoration: const InputDecoration(labelText: 'Username Minecraft'),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _passCtrl,
                      obscureText: true,
                      decoration: const InputDecoration(labelText: 'Parolă'),
                    ),
                    if (_isRegister) ...[
                      const SizedBox(height: 12),
                      TextField(
                        controller: _codeCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Cod /registerweb (opțional în dev)',
                        ),
                      ),
                    ],
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!, style: const TextStyle(color: AppColors.red, fontSize: 12)),
                    ],
                    const SizedBox(height: 20),
                    SizedBox(
                      width: double.infinity,
                      child: CupertinoButton(
                        color: AppColors.ice,
                        borderRadius: BorderRadius.circular(12),
                        onPressed: _loading ? null : _submit,
                        child: _loading
                            ? const CupertinoActivityIndicator(color: AppColors.bg)
                            : Text(
                                _isRegister ? 'Creează IceLegends ID' : 'Intră în Portal',
                                style: const TextStyle(color: AppColors.bg, fontWeight: FontWeight.w800),
                              ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
