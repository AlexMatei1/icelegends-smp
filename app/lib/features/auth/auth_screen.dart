import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  int _segment = 0; // 0 = Login, 1 = Cont Nou
  bool _submitting = false;
  bool _obscurePassword = true;
  String? _errorMessage;

  final _identifierCtrl = TextEditingController();
  final _usernameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _registerWebCodeCtrl = TextEditingController();

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _usernameCtrl.dispose();
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _registerWebCodeCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _errorMessage = null;
      _submitting = true;
    });

    try {
      final auth = ref.read(authProvider.notifier);
      if (_segment == 0) {
        final id = _identifierCtrl.text.trim();
        final pass = _passwordCtrl.text;
        if (id.isEmpty || pass.isEmpty) {
          throw const ApiError(
            code: 'VALIDATION_ERROR',
            message: 'Completează identificatorul și parola.',
          );
        }
        await auth.login(identifier: id, password: pass);
      } else {
        final username = _usernameCtrl.text.trim();
        final email = _emailCtrl.text.trim();
        final pass = _passwordCtrl.text;

        if (!RegExp(r'^[A-Za-z0-9_]{3,16}$').hasMatch(username)) {
          throw const ApiError(
            code: 'VALIDATION_ERROR',
            message: 'Username-ul trebuie să aibă 3-16 caractere (A-Z, 0-9, _).',
          );
        }
        if (!email.contains('@') || !email.contains('.')) {
          throw const ApiError(
            code: 'VALIDATION_ERROR',
            message: 'Introdu o adresă de email validă.',
          );
        }
        if (pass.length < 8 || pass.length > 72) {
          throw const ApiError(
            code: 'VALIDATION_ERROR',
            message: 'Parola trebuie să aibă între 8 și 72 de caractere.',
          );
        }

        await auth.register(
          username: username,
          email: email,
          password: pass,
        );
      }
    } catch (err) {
      final apiErr = extractApiError(err);
      if (mounted) {
        setState(() => _errorMessage = apiErr.message);
      }
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IceBackground(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _buildBrandHeader(),
                    const SizedBox(height: 24),
                    IceCard(
                      padding: const EdgeInsets.all(18),
                      borderColor: IceColors.iceCyan.withValues(alpha: 0.28),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          CupertinoSlidingSegmentedControl<int>(
                            groupValue: _segment,
                            backgroundColor: IceColors.bgDeep,
                            thumbColor:
                                IceColors.iceCyan.withValues(alpha: 0.22),
                            children: const {
                              0: Padding(
                                padding: EdgeInsets.symmetric(vertical: 8),
                                child: Text(
                                  'Autentificare',
                                  style: TextStyle(
                                    color: IceColors.textPrimary,
                                    fontWeight: FontWeight.w600,
                                    fontSize: 13,
                                  ),
                                ),
                              ),
                              1: Padding(
                                padding: EdgeInsets.symmetric(vertical: 8),
                                child: Text(
                                  'Cont Nou',
                                  style: TextStyle(
                                    color: IceColors.textPrimary,
                                    fontWeight: FontWeight.w600,
                                    fontSize: 13,
                                  ),
                                ),
                              ),
                            },
                            onValueChanged: (val) {
                              if (val == null) return;
                              setState(() {
                                _segment = val;
                                _errorMessage = null;
                              });
                            },
                          ),
                          const SizedBox(height: 18),
                          if (_segment == 0) ...[
                            _buildField(
                              controller: _identifierCtrl,
                              label: 'Username sau Email',
                              placeholder: 'FrostKnight sau email@exemplu.ro',
                              icon: CupertinoIcons.person_fill,
                            ),
                          ] else ...[
                            _buildField(
                              controller: _usernameCtrl,
                              label: 'Username Minecraft',
                              placeholder: '3-16 caractere (A-Z, 0-9, _)',
                              icon: CupertinoIcons.game_controller_solid,
                            ),
                            const SizedBox(height: 12),
                            _buildField(
                              controller: _emailCtrl,
                              label: 'Email',
                              placeholder: 'jucator@icelegends.ro',
                              icon: CupertinoIcons.mail_solid,
                              keyboardType: TextInputType.emailAddress,
                            ),
                          ],
                          const SizedBox(height: 12),
                          _buildField(
                            controller: _passwordCtrl,
                            label: 'Parolă',
                            placeholder: _segment == 0
                                ? 'Introdu parola'
                                : 'Minim 8 caractere',
                            icon: CupertinoIcons.lock_fill,
                            obscureText: _obscurePassword,
                            suffix: CupertinoButton(
                              padding: EdgeInsets.zero,
                              onPressed: () {
                                setState(
                                  () => _obscurePassword = !_obscurePassword,
                                );
                              },
                              child: Icon(
                                _obscurePassword
                                    ? CupertinoIcons.eye_fill
                                    : CupertinoIcons.eye_slash_fill,
                                size: 18,
                                color: IceColors.textMuted,
                              ),
                            ),
                          ),
                          if (_segment == 1) ...[
                            const SizedBox(height: 12),
                            _buildField(
                              controller: _registerWebCodeCtrl,
                              label: 'Cod /registerweb (opțional)',
                              placeholder: 'Ex: ICE7K9 — conectare Minecraft',
                              icon: CupertinoIcons.link,
                            ),
                            const SizedBox(height: 6),
                            const Text(
                              'După crearea contului poți genera un cod live de conectare în HUD pentru sincronizarea cu serverul Minecraft.',
                              style: TextStyle(
                                color: IceColors.textMuted,
                                fontSize: 11,
                              ),
                            ),
                          ],
                          if (_errorMessage != null) ...[
                            const SizedBox(height: 14),
                            Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color:
                                    IceColors.crimson.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(
                                  color:
                                      IceColors.crimson.withValues(alpha: 0.45),
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    CupertinoIcons.exclamationmark_circle_fill,
                                    color: IceColors.crimson,
                                    size: 16,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _errorMessage!,
                                      style: const TextStyle(
                                        color: IceColors.textPrimary,
                                        fontSize: 12,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                          const SizedBox(height: 18),
                          SizedBox(
                            height: 48,
                            child: CupertinoButton(
                              padding: EdgeInsets.zero,
                              borderRadius: BorderRadius.circular(12),
                              color: IceColors.iceCyan,
                              onPressed: _submitting ? null : _submit,
                              child: _submitting
                                  ? const CupertinoActivityIndicator(
                                      color: IceColors.bgDeep,
                                    )
                                  : Text(
                                      _segment == 0
                                          ? 'Intră în IceLegends'
                                          : 'Creează Cont RPG',
                                      style: const TextStyle(
                                        color: IceColors.bgDeep,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 15,
                                      ),
                                    ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'IceLegends SMP RPG v4 • Companion iOS\nEndpoint: $kApiBaseUrl',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: IceColors.textMuted,
                        fontSize: 11,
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

  Widget _buildBrandHeader() {
    return Column(
      children: [
        Container(
          width: 68,
          height: 68,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [IceColors.iceCyan, IceColors.auroraViolet],
            ),
            boxShadow: [
              BoxShadow(
                color: IceColors.iceCyan.withValues(alpha: 0.35),
                blurRadius: 24,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          child: const Icon(
            Icons.ac_unit_rounded,
            size: 36,
            color: IceColors.bgDeep,
          ),
        ),
        const SizedBox(height: 14),
        Text(
          'ICELEGENDS v4',
          style: headingStyle(
            fontSize: 26,
            fontWeight: FontWeight.w800,
            letterSpacing: 1.4,
          ),
        ),
        const SizedBox(height: 4),
        const Text(
          'Second-Screen SMP RPG • Economie & RCON Live',
          textAlign: TextAlign.center,
          style: TextStyle(color: IceColors.frost, fontSize: 13),
        ),
      ],
    );
  }

  Widget _buildField({
    required TextEditingController controller,
    required String label,
    required String placeholder,
    required IconData icon,
    bool obscureText = false,
    TextInputType keyboardType = TextInputType.text,
    Widget? suffix,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            color: IceColors.textSecondary,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 6),
        CupertinoTextField(
          controller: controller,
          obscureText: obscureText,
          keyboardType: keyboardType,
          autocorrect: false,
          placeholder: placeholder,
          placeholderStyle: const TextStyle(
            color: IceColors.textMuted,
            fontSize: 13,
          ),
          style: const TextStyle(color: IceColors.textPrimary, fontSize: 14),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          prefix: Padding(
            padding: const EdgeInsets.only(left: 12),
            child: Icon(icon, size: 17, color: IceColors.iceCyan),
          ),
          suffix: suffix,
          decoration: BoxDecoration(
            color: IceColors.bgElevated,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: IceColors.borderFrost),
          ),
        ),
      ],
    );
  }
}
