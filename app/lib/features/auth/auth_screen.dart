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
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 22),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _buildBrandHeader(),
                    const SizedBox(height: 18),
                    IceCard(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
                      borderColor: IceColors.gold.withValues(alpha: 0.72),
                      elevated: true,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            _segment == 0
                                ? 'POARTA CITADELEI'
                                : 'ÎNSCRIERE ÎN ORDIN',
                            textAlign: TextAlign.center,
                            style: headingStyle(
                              fontSize: 12,
                              color: IceColors.goldLight,
                              letterSpacing: 0.9,
                            ),
                          ),
                          const RpgDivider(verticalPadding: 10),
                          RpgSegmentedBar(
                            labels: const ['Autentificare', 'Cont Nou'],
                            selectedIndex: _segment,
                            onChanged: (val) {
                              if (val == _segment) return;
                              setState(() {
                                _segment = val;
                                _errorMessage = null;
                              });
                            },
                          ),
                          const SizedBox(height: 16),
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
                              padding: const EdgeInsets.only(right: 6),
                              onPressed: () {
                                setState(
                                  () => _obscurePassword = !_obscurePassword,
                                );
                              },
                              child: Icon(
                                _obscurePassword
                                    ? CupertinoIcons.eye_fill
                                    : CupertinoIcons.eye_slash_fill,
                                size: 17,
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
                            Text(
                              'După crearea contului poți genera un cod live de conectare în Codex pentru sincronizarea cu serverul Minecraft.',
                              style: bodyStyle(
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
                                    IceColors.crimson.withValues(alpha: 0.16),
                                border: Border.all(
                                  color: IceColors.crimson,
                                  width: 2,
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
                                      style: bodyStyle(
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
                          RpgGoldButton(
                            label: _segment == 0
                                ? 'Intră în IceLegends'
                                : 'Creează Cont RPG',
                            icon: _segment == 0
                                ? Icons.shield_outlined
                                : Icons.auto_awesome_rounded,
                            loading: _submitting,
                            onPressed: _submit,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'ICELEGENDS SMP RPG v4 • COMPANION iOS\n$kApiBaseUrl',
                      textAlign: TextAlign.center,
                      style: monoStyle(
                        color: IceColors.textMuted.withValues(alpha: 0.8),
                        fontSize: 10,
                        fontWeight: FontWeight.w500,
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
        const McSlot(
          size: 76,
          accentColor: IceColors.iceCyan,
          showRarityBar: true,
          padding: EdgeInsets.all(8),
          child: RpgCrest(size: 56),
        ),
        const SizedBox(height: 12),
        Text(
          'ICELEGENDS',
          style: headingStyle(
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: IceColors.goldLight,
            letterSpacing: 1.8,
          ),
        ),
        const SizedBox(height: 4),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
          decoration: BoxDecoration(
            color: IceColors.slotBg,
            border: Border.all(
              color: IceColors.iceCyan.withValues(alpha: 0.7),
              width: 1.5,
            ),
          ),
          child: Text(
            'CITADELA NORDULUI • SMP v4',
            textAlign: TextAlign.center,
            style: pixelStyle(
              fontSize: 8.5,
              color: IceColors.iceCyan,
              letterSpacing: 0.7,
            ),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          'Economie vie, Bresle & RCON din Citadela Boreală',
          textAlign: TextAlign.center,
          style: bodyStyle(color: IceColors.textMuted, fontSize: 12),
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
          label.toUpperCase(),
          style: pixelStyle(
            color: IceColors.textSecondary,
            fontSize: 8,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.4,
          ),
        ),
        const SizedBox(height: 5),
        CupertinoTextField(
          controller: controller,
          obscureText: obscureText,
          keyboardType: keyboardType,
          autocorrect: false,
          placeholder: placeholder,
          placeholderStyle: bodyStyle(
            color: IceColors.textMuted.withValues(alpha: 0.78),
            fontSize: 12.5,
          ),
          style: bodyStyle(color: IceColors.textPrimary, fontSize: 13.5),
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 11),
          prefix: Padding(
            padding: const EdgeInsets.only(left: 10),
            child: Icon(icon, size: 15, color: IceColors.gold),
          ),
          suffix: suffix,
          decoration: mcFieldDecoration(),
        ),
      ],
    );
  }
}
