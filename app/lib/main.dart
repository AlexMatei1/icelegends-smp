import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timeago/timeago.dart' as timeago;
import 'core/auth/auth_provider.dart';
import 'core/shell/main_shell.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/auth_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  timeago.setLocaleMessages('ro', timeago.RoMessages());
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarBrightness: Brightness.dark,
    statusBarIconBrightness: Brightness.light,
  ));
  runApp(const ProviderScope(child: IceLegendsApp()));
}

class IceLegendsApp extends ConsumerWidget {
  const IceLegendsApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authProvider);
    return MaterialApp(
      title: 'IceLegends SMP RPG',
      theme: buildAppTheme(),
      debugShowCheckedModeBanner: false,
      home: auth.when(
        loading: () => const Scaffold(
          body: Center(child: CupertinoActivityIndicator(color: AppColors.ice)),
        ),
        error: (_, __) => const AuthScreen(),
        data: (user) => user == null ? const AuthScreen() : const MainShell(),
      ),
    );
  }
}
