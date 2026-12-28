import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/auth_provider.dart';
import 'core/main_shell.dart';
import 'core/theme.dart';
import 'features/auth_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
    DeviceOrientation.portraitDown,
  ]);

  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarBrightness: Brightness.dark,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: LunarColors.base,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );

  runApp(const ProviderScope(child: IceLegendsApp()));
}

class IceLegendsApp extends ConsumerWidget {
  const IceLegendsApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authProvider);

    return MaterialApp(
      title: 'IceLegends SMP',
      debugShowCheckedModeBanner: false,
      theme: LunarTheme.darkTheme,
      darkTheme: LunarTheme.darkTheme,
      themeMode: ThemeMode.dark,
      home: authState.when(
        loading: () => const _SplashScreen(),
        error: (_, __) => const AuthScreen(),
        data: (user) => user == null ? const AuthScreen() : const MainShell(),
      ),
    );
  }
}

class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LunarColors.base,
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const LunarBrandMark(size: 56),
            const SizedBox(height: 18),
            Text(
              'ICELEGENDS SMP',
              style: LunarTheme.display(
                size: 20,
                weight: FontWeight.w700,
                letterSpacing: -0.3,
              ),
            ),
            const SizedBox(height: 20),
            const CupertinoActivityIndicator(
              radius: 11,
              color: LunarColors.ice,
            ),
          ],
        ),
      ),
    );
  }
}
