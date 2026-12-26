import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timeago/timeago.dart' as timeago;
import 'core/auth/auth_provider.dart';
import 'core/shell/main_shell.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/auth_screen.dart';
import 'shared/widgets/ice_widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
  ]);

  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarBrightness: Brightness.dark,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: IceColors.bg,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );

  timeago.setLocaleMessages('ro', timeago.RoMessages());

  runApp(
    const ProviderScope(
      child: IceLegendsApp(),
    ),
  );
}

class IceLegendsApp extends ConsumerWidget {
  const IceLegendsApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authProvider);

    return MaterialApp(
      title: 'IceLegends SMP RPG v4',
      debugShowCheckedModeBanner: false,
      theme: buildIceAuroraTheme(),
      home: authState.when(
        loading: () => const _IceSplashScreen(),
        error: (_, __) => const AuthScreen(),
        data: (user) => user == null ? const AuthScreen() : const MainShell(),
      ),
    );
  }
}

class _IceSplashScreen extends StatelessWidget {
  const _IceSplashScreen();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IceBackground(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 48),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const RpgCrest(size: 86),
                const SizedBox(height: 18),
                Text(
                  'ICELEGENDS',
                  style: headingStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                    color: IceColors.goldLight,
                    letterSpacing: 3.2,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'SMP RPG • CITADELA v4',
                  style: headingStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w600,
                    color: IceColors.frost,
                    letterSpacing: 2.2,
                  ),
                ),
                const RpgDivider(verticalPadding: 14),
                const CupertinoActivityIndicator(color: IceColors.gold),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
