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
      systemNavigationBarColor: IceColors.bgDeep,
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
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(18),
                  gradient: const LinearGradient(
                    colors: [IceColors.iceCyan, IceColors.auroraViolet],
                  ),
                ),
                child: const Icon(
                  Icons.ac_unit_rounded,
                  size: 34,
                  color: IceColors.bgDeep,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'ICELEGENDS v4',
                style: headingStyle(fontSize: 22, letterSpacing: 1.3),
              ),
              const SizedBox(height: 16),
              const CupertinoActivityIndicator(color: IceColors.iceCyan),
            ],
          ),
        ),
      ),
    );
  }
}
