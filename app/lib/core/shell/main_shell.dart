import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../features/admin/admin_screen.dart';
import '../../features/community/community_screen.dart';
import '../../features/hud/hud_screen.dart';
import '../../features/market/market_screen.dart';
import '../../features/rpg/rpg_screen.dart';
import '../auth/auth_provider.dart';
import '../theme/app_theme.dart';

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
    final showAdmin = user?.isStaff == true;

    final screens = <Widget>[
      const HudScreen(),
      const MarketScreen(),
      const RpgScreen(),
      const CommunityScreen(),
      if (showAdmin) const AdminScreen(),
    ];

    final safeIndex = _index.clamp(0, screens.length - 1);

    final items = <BottomNavigationBarItem>[
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.shield_lefthalf_fill),
        label: 'HUD',
      ),
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.chart_bar_alt_fill),
        label: 'Piață',
      ),
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.sparkles),
        label: 'RPG',
      ),
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.chat_bubble_2_fill),
        label: 'Social',
      ),
      if (showAdmin)
        const BottomNavigationBarItem(
          icon: Icon(CupertinoIcons.command),
          label: 'Admin',
        ),
    ];

    return Scaffold(
      extendBody: true,
      body: IndexedStack(
        index: safeIndex,
        children: screens,
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          border: Border(
            top: BorderSide(color: IceColors.borderFrost, width: 0.8),
          ),
        ),
        child: CupertinoTabBar(
          currentIndex: safeIndex,
          onTap: (i) => setState(() => _index = i),
          backgroundColor: IceColors.bgSurface.withValues(alpha: 0.94),
          activeColor: IceColors.iceCyan,
          inactiveColor: IceColors.textMuted,
          iconSize: 22,
          items: items,
        ),
      ),
    );
  }
}
