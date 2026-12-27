import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../features/admin/admin_screen.dart';
import '../../features/community/community_screen.dart';
import '../../features/hud/hud_screen.dart';
import '../../features/map/citadel_map_screen.dart';
import '../../features/market/market_screen.dart';
import '../../features/rpg/rpg_screen.dart';
import '../../shared/widgets/ice_widgets.dart';
import '../auth/auth_provider.dart';
import '../theme/app_theme.dart';

class _HotbarTabDef {
  final String slotNum;
  final IconData icon;
  final String label;
  final Color accent;

  const _HotbarTabDef({
    required this.slotNum,
    required this.icon,
    required this.label,
    required this.accent,
  });
}

class MainShell extends ConsumerStatefulWidget {
  const MainShell({super.key});

  @override
  ConsumerState<MainShell> createState() => _MainShellState();
}

class _MainShellState extends ConsumerState<MainShell> {
  int _index = 0;
  int? _marketSegmentRequest;
  int _marketRequestSeq = 0;
  int? _rpgSegmentRequest;
  int _rpgRequestSeq = 0;

  void _handleLandmarkNavigate(CitadelDestination dest) {
    final user = ref.read(authProvider).valueOrNull;
    final maxIdx = user?.isStaff == true ? 5 : 4;
    final targetIdx = dest.tabIndex.clamp(0, maxIdx);

    setState(() {
      _index = targetIdx;
      if (targetIdx == 2 && dest.subSegment != null) {
        _marketSegmentRequest = dest.subSegment;
        _marketRequestSeq++;
      } else if (targetIdx == 3 && dest.subSegment != null) {
        _rpgSegmentRequest = dest.subSegment;
        _rpgRequestSeq++;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    final showAdmin = user?.isStaff == true;

    final screens = <Widget>[
      CitadelMapScreen(onNavigate: _handleLandmarkNavigate),
      const HudScreen(),
      MarketScreen(
        requestedSegment: _marketSegmentRequest,
        segmentRequestSeq: _marketRequestSeq,
      ),
      RpgScreen(
        requestedSegment: _rpgSegmentRequest,
        segmentRequestSeq: _rpgRequestSeq,
      ),
      const CommunityScreen(),
      if (showAdmin) const AdminScreen(),
    ];

    final safeIndex = _index.clamp(0, screens.length - 1);

    final tabs = <_HotbarTabDef>[
      const _HotbarTabDef(
        slotNum: '1',
        icon: Icons.map_rounded,
        label: 'Citadelă',
        accent: IceColors.iceCyan,
      ),
      const _HotbarTabDef(
        slotNum: '2',
        icon: CupertinoIcons.shield_lefthalf_fill,
        label: 'Codex',
        accent: IceColors.goldLight,
      ),
      const _HotbarTabDef(
        slotNum: '3',
        icon: Icons.storefront_rounded,
        label: 'Piață',
        accent: IceColors.xpGreen,
      ),
      const _HotbarTabDef(
        slotNum: '4',
        icon: CupertinoIcons.flame_fill,
        label: 'RPG',
        accent: Color(0xFFF97316),
      ),
      const _HotbarTabDef(
        slotNum: '5',
        icon: CupertinoIcons.chat_bubble_2_fill,
        label: 'Social',
        accent: Color(0xFF38BDF8),
      ),
      if (showAdmin)
        const _HotbarTabDef(
          slotNum: '6',
          icon: CupertinoIcons.command,
          label: 'Admin',
          accent: IceColors.crimson,
        ),
    ];

    final bottomInset = MediaQuery.of(context).padding.bottom;
    final userLevel = user?.level ?? 1;
    final hudArmor = user == null ? 0 : (10 + userLevel).clamp(12, 20);
    final xpPct = ((user?.xpProgress ?? 0) * 100).round();

    return Scaffold(
      extendBody: true,
      body: IndexedStack(
        index: safeIndex,
        children: screens,
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: IceColors.bevelDark,
          border: Border(
            top: BorderSide(color: IceColors.bevelLight, width: 2),
          ),
        ),
        padding: EdgeInsets.fromLTRB(
          8,
          6,
          8,
          bottomInset > 0 ? bottomInset : 8,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // 10 Pixel Hearts + 10 Pixel Frost Armor Shields above the XP Bar
            Padding(
              padding: const EdgeInsets.fromLTRB(2, 0, 2, 4),
              child: McHudStatusBars(
                health: user == null ? 0 : 20,
                armor: hudArmor,
              ),
            ),
            // Classic green Minecraft XP Bar sitting directly above the Hotbar
            Padding(
              padding: const EdgeInsets.fromLTRB(2, 0, 2, 5),
              child: McXpBar(
                level: userLevel,
                progress: user?.xpProgress ?? 0,
                height: 8,
                rightLabel: '$xpPct% XP',
              ),
            ),
            // Authentic Minecraft Hotbar Frame with square recessed McSlots
            Container(
              padding: const EdgeInsets.all(3),
              decoration: const BoxDecoration(
                color: Color(0xFF151922),
                border: Border(
                  top: BorderSide(color: IceColors.bevelLight, width: 2),
                  left: BorderSide(color: IceColors.bevelLight, width: 2),
                  right: BorderSide(color: IceColors.bevelDark, width: 2),
                  bottom: BorderSide(color: IceColors.bevelDark, width: 2),
                ),
              ),
              child: Row(
                children: [
                  for (int i = 0; i < tabs.length; i++)
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 1.5),
                        child: _HotbarSlotButton(
                          def: tabs[i],
                          active: i == safeIndex,
                          onTap: () {
                            if (i != safeIndex) {
                              setState(() => _index = i);
                            }
                          },
                        ),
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

class _HotbarSlotButton extends StatelessWidget {
  final _HotbarTabDef def;
  final bool active;
  final VoidCallback onTap;

  const _HotbarSlotButton({
    required this.def,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Transform.translate(
      offset: Offset(0, active ? -1.5 : 0),
      child: McSlot(
        height: 50,
        slotNumber: def.slotNum,
        selected: active,
        accentColor: active ? def.accent : null,
        padding: const EdgeInsets.fromLTRB(3, 6, 3, 4),
        onTap: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              def.icon,
              size: active ? 19 : 17,
              color: active ? def.accent : IceColors.textMuted,
            ),
            const SizedBox(height: 2),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                def.label.toUpperCase(),
                maxLines: 1,
                style: pixelStyle(
                  fontSize: 7.2,
                  fontWeight: FontWeight.w700,
                  color: active ? IceColors.selectorWhite : IceColors.textMuted,
                  letterSpacing: 0.1,
                  shadows: const [
                    Shadow(color: Colors.black, offset: Offset(1, 1)),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
