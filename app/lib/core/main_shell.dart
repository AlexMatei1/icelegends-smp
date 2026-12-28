import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../features/admin_screen.dart';
import '../features/home_screen.dart';
import '../features/market_screen.dart';
import '../features/rpg_screen.dart';
import '../features/social_screen.dart';
import 'api.dart';
import 'auth_provider.dart';
import 'theme.dart';

class MainShell extends ConsumerWidget {
  const MainShell({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).valueOrNull;
    final isStaff = user?.isStaff ?? false;

    final pages = <Widget>[
      const HomeScreen(),
      const RpgScreen(),
      const MarketScreen(),
      const SocialScreen(),
      if (isStaff) const AdminScreen(),
    ];

    final rawIndex = ref.watch(selectedTabProvider);
    final currentIndex = rawIndex >= pages.length ? 0 : rawIndex;

    final items = <BottomNavigationBarItem>[
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.house),
        activeIcon: Icon(CupertinoIcons.house_fill),
        label: 'Home',
      ),
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.shield),
        activeIcon: Icon(CupertinoIcons.shield_fill),
        label: 'RPG',
      ),
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.bag),
        activeIcon: Icon(CupertinoIcons.bag_fill),
        label: 'Market',
      ),
      const BottomNavigationBarItem(
        icon: Icon(CupertinoIcons.chat_bubble_2),
        activeIcon: Icon(CupertinoIcons.chat_bubble_2_fill),
        label: 'Social',
      ),
      if (isStaff)
        const BottomNavigationBarItem(
          icon: Icon(CupertinoIcons.slider_horizontal_3),
          activeIcon: Icon(CupertinoIcons.slider_horizontal_3),
          label: 'Admin',
        ),
    ];

    return Scaffold(
      backgroundColor: LunarColors.base,
      body: IndexedStack(
        index: currentIndex,
        children: pages,
      ),
      bottomNavigationBar: CupertinoTabBar(
        currentIndex: currentIndex,
        onTap: (index) {
          if (index != currentIndex) {
            HapticFeedback.selectionClick();
            ref.read(selectedTabProvider.notifier).state = index;
          }
        },
        backgroundColor: LunarColors.base.withValues(alpha: 0.94),
        activeColor: LunarColors.ice,
        inactiveColor: LunarColors.textSubtle,
        iconSize: 22,
        border: Border(
          top: BorderSide(color: LunarColors.border, width: 1),
        ),
        items: items,
      ),
    );
  }
}
