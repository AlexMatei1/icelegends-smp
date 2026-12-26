import 'dart:math' as math;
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

class _NavTabDef {
  final IconData icon;
  final String label;

  const _NavTabDef({required this.icon, required this.label});
}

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

    final tabs = <_NavTabDef>[
      const _NavTabDef(icon: CupertinoIcons.shield_lefthalf_fill, label: 'HUD'),
      const _NavTabDef(icon: CupertinoIcons.chart_bar_alt_fill, label: 'Piață'),
      const _NavTabDef(icon: CupertinoIcons.flame_fill, label: 'RPG'),
      const _NavTabDef(icon: CupertinoIcons.chat_bubble_2_fill, label: 'Social'),
      if (showAdmin)
        const _NavTabDef(icon: CupertinoIcons.command, label: 'Admin'),
    ];

    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Scaffold(
      extendBody: true,
      body: IndexedStack(
        index: safeIndex,
        children: screens,
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Color(0xF7161E2E),
              Color(0xFC0C1018),
            ],
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.55),
              blurRadius: 16,
              offset: const Offset(0, -4),
            ),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Thin antique gold top rule with centered frost diamond
            SizedBox(
              height: 3,
              child: Stack(
                alignment: Alignment.center,
                clipBehavior: Clip.none,
                children: [
                  Container(
                    height: 1.1,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          IceColors.goldDark.withValues(alpha: 0.45),
                          IceColors.gold.withValues(alpha: 0.9),
                          IceColors.goldLight,
                          IceColors.gold.withValues(alpha: 0.9),
                          IceColors.goldDark.withValues(alpha: 0.45),
                        ],
                      ),
                    ),
                  ),
                  Transform.rotate(
                    angle: math.pi / 4,
                    child: Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: IceColors.frost,
                        border: Border.all(
                          color: IceColors.goldLight,
                          width: 0.8,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: EdgeInsets.fromLTRB(6, 6, 6, bottomInset > 0 ? bottomInset : 8),
              child: Row(
                children: [
                  for (int i = 0; i < tabs.length; i++)
                    Expanded(
                      child: _RpgNavButton(
                        def: tabs[i],
                        active: i == safeIndex,
                        onTap: () => setState(() => _index = i),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RpgNavButton extends StatelessWidget {
  final _NavTabDef def;
  final bool active;
  final VoidCallback onTap;

  const _RpgNavButton({
    required this.def,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        margin: const EdgeInsets.symmetric(horizontal: 2),
        padding: const EdgeInsets.symmetric(vertical: 6),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(5),
          gradient: active
              ? LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    IceColors.gold.withValues(alpha: 0.18),
                    IceColors.gold.withValues(alpha: 0.04),
                  ],
                )
              : null,
          border: Border.all(
            color: active
                ? IceColors.gold.withValues(alpha: 0.42)
                : Colors.transparent,
            width: 0.8,
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              def.icon,
              size: 20,
              color: active ? IceColors.goldLight : IceColors.textMuted,
            ),
            const SizedBox(height: 3),
            Text(
              def.label.toUpperCase(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: headingStyle(
                fontSize: 9,
                fontWeight: active ? FontWeight.w800 : FontWeight.w600,
                color: active ? IceColors.goldLight : IceColors.textMuted,
                letterSpacing: 0.55,
              ),
            ),
            const SizedBox(height: 2),
            if (active)
              Transform.rotate(
                angle: math.pi / 4,
                child: Container(
                  width: 4,
                  height: 4,
                  color: IceColors.gold,
                ),
              )
            else
              const SizedBox(height: 4),
          ],
        ),
      ),
    );
  }
}
