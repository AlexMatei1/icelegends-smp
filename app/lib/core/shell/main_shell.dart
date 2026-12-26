import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../auth/auth_provider.dart';
import '../theme/app_theme.dart';
import '../../features/hud/hud_screen.dart';
import '../../features/market/market_screen.dart';
import '../../features/rpg/rpg_screen.dart';
import '../../features/community/community_screen.dart';
import '../../features/admin/admin_screen.dart';

class MainShell extends ConsumerStatefulWidget {
  const MainShell({super.key});

  @override
  ConsumerState<MainShell> createState() => _MainShellState();
}

class _MainShellState extends ConsumerState<MainShell> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    final isStaff = user?.isStaff == true;

    final pages = [
      const HudScreen(),
      const MarketScreen(),
      const RpgScreen(),
      const CommunityScreen(),
      if (isStaff) const AdminScreen(),
    ];

    final safeIdx = _index >= pages.length ? 0 : _index;

    return Scaffold(
      body: IndexedStack(index: safeIdx, children: pages),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: safeIdx,
        onTap: (i) => setState(() => _index = i),
        type: BottomNavigationBarType.fixed,
        backgroundColor: AppColors.surface,
        selectedItemColor: AppColors.ice,
        unselectedItemColor: AppColors.textMuted,
        items: [
          const BottomNavigationBarItem(icon: Icon(CupertinoIcons.sparkles), label: 'HUD'),
          const BottomNavigationBarItem(icon: Icon(CupertinoIcons.bag_fill), label: 'Piață'),
          const BottomNavigationBarItem(icon: Icon(CupertinoIcons.flame_fill), label: 'RPG'),
          const BottomNavigationBarItem(icon: Icon(CupertinoIcons.chat_bubble_2_fill), label: 'Social'),
          if (isStaff)
            const BottomNavigationBarItem(icon: Icon(CupertinoIcons.shield_lefthalf_fill), label: 'Admin'),
        ],
      ),
    );
  }
}
