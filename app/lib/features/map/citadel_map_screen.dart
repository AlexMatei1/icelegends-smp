import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ws/live_ws_service.dart';
import '../../shared/widgets/ice_widgets.dart';

/// Destination target when tapping a landmark on the Citadel Map.
class CitadelDestination {
  final int tabIndex;
  final int? subSegment;

  const CitadelDestination({required this.tabIndex, this.subSegment});
}

class _MapLandmark {
  final String id;
  final String title;
  final String subtitle;
  final String slotNum;
  final Offset normPos; // 0..1 relative to map canvas
  final IconData icon;
  final Color accent;
  final int tabIndex;
  final int? subSegment;
  final bool staffOnly;

  const _MapLandmark({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.slotNum,
    required this.normPos,
    required this.icon,
    required this.accent,
    required this.tabIndex,
    this.subSegment,
    this.staffOnly = false,
  });
}

const List<_MapLandmark> _kLandmarks = [
  _MapLandmark(
    id: 'codex',
    title: 'Turnul Codexului',
    subtitle: 'HUD, Măiestrie & Curier',
    slotNum: '2',
    normPos: Offset(0.50, 0.20),
    icon: CupertinoIcons.shield_lefthalf_fill,
    accent: IceColors.iceCyan,
    tabIndex: 1,
  ),
  _MapLandmark(
    id: 'exchange',
    title: 'Piața de Gheață',
    subtitle: 'Bursă & Grafice Live',
    slotNum: '3',
    normPos: Offset(0.20, 0.43),
    icon: Icons.storefront_rounded,
    accent: IceColors.xpGreen,
    tabIndex: 2,
    subSegment: 0,
  ),
  _MapLandmark(
    id: 'auctions',
    title: 'Licitații Polare',
    subtitle: 'Oferte Live & Relicve',
    slotNum: '3',
    normPos: Offset(0.80, 0.43),
    icon: Icons.gavel_rounded,
    accent: IceColors.mythic,
    tabIndex: 2,
    subSegment: 1,
  ),
  _MapLandmark(
    id: 'vault',
    title: 'Seiful /claim',
    subtitle: 'Livrări în Minecraft',
    slotNum: '3',
    normPos: Offset(0.22, 0.72),
    icon: CupertinoIcons.cube_box_fill,
    accent: IceColors.gold,
    tabIndex: 2,
    subSegment: 3,
  ),
  _MapLandmark(
    id: 'forge',
    title: 'Forja & Arhonte',
    subtitle: 'Extractoare & Consiliu',
    slotNum: '4',
    normPos: Offset(0.79, 0.72),
    icon: CupertinoIcons.flame_fill,
    accent: Color(0xFFF97316),
    tabIndex: 3,
    subSegment: 0,
  ),
  _MapLandmark(
    id: 'social',
    title: 'Taverna & Social',
    subtitle: 'Chat MC, Clanuri & Top',
    slotNum: '5',
    normPos: Offset(0.50, 0.83),
    icon: CupertinoIcons.chat_bubble_2_fill,
    accent: Color(0xFF38BDF8),
    tabIndex: 4,
  ),
  _MapLandmark(
    id: 'admin',
    title: 'Bastionul Admin',
    subtitle: 'RCON, Tichete & KPI',
    slotNum: '6',
    normPos: Offset(0.82, 0.19),
    icon: CupertinoIcons.command,
    accent: IceColors.crimson,
    tabIndex: 5,
    staffOnly: true,
  ),
];

/// Interactive Nordic Minecraft Citadel Map Screen (Hotbar slot `[1]`).
class CitadelMapScreen extends ConsumerStatefulWidget {
  final ValueChanged<CitadelDestination> onNavigate;

  const CitadelMapScreen({
    super.key,
    required this.onNavigate,
  });

  @override
  ConsumerState<CitadelMapScreen> createState() => _CitadelMapScreenState();
}

class _CitadelMapScreenState extends ConsumerState<CitadelMapScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _animCtrl;
  final TransformationController _transformCtrl = TransformationController();
  StreamSubscription<LiveWsFrame>? _wsSub;
  StreamSubscription<bool>? _connSub;

  int _vaultReadyCount = 0;
  int _bankBalance = 0;
  int _liveEventsCount = 0;
  bool _wsOnline = false;
  bool _zoomed = false;
  String? _hoveredId;

  @override
  void initState() {
    super.initState();
    _animCtrl = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 6),
    )..repeat();

    _wsOnline = LiveWsService.instance.isConnected;
    _connSub = LiveWsService.instance.connectionState.listen((connected) {
      if (mounted && _wsOnline != connected) {
        setState(() => _wsOnline = connected);
      }
    });
    _wsSub = LiveWsService.instance.frames.listen((frame) {
      if (!mounted) return;
      if (frame.type == 'event_launched') {
        _loadTelemetry();
      }
    });

    _transformCtrl.addListener(_onTransformChanged);
    _loadTelemetry();
  }

  @override
  void dispose() {
    _transformCtrl.removeListener(_onTransformChanged);
    _transformCtrl.dispose();
    _connSub?.cancel();
    _wsSub?.cancel();
    _animCtrl.dispose();
    super.dispose();
  }

  void _onTransformChanged() {
    final scale = _transformCtrl.value.getMaxScaleOnAxis();
    final nowZoomed = scale > 1.05;
    if (nowZoomed != _zoomed && mounted) {
      setState(() => _zoomed = nowZoomed);
    }
  }

  Future<Map<String, dynamic>?> _safeGet(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async {
    try {
      final res = await ApiClient.instance.dio.get<Map<String, dynamic>>(
        path,
        queryParameters: queryParameters,
      );
      return res.data;
    } catch (_) {
      return null;
    }
  }

  Future<void> _loadTelemetry() async {
    final results = await Future.wait<Map<String, dynamic>?>([
      _safeGet('/api/vault', queryParameters: {'status': 'ready'}),
      _safeGet('/api/bank'),
      _safeGet('/api/events'),
    ]);

    if (!mounted) return;
    final vaultData = results[0];
    final bankData = results[1];
    final eventsData = results[2];

    int liveCount = 0;
    final evList = eventsData?['events'];
    if (evList is List) {
      for (final item in evList.whereType<Map>()) {
        if (item['status']?.toString() == 'live') {
          liveCount++;
        }
      }
    }

    setState(() {
      if (vaultData != null) {
        _vaultReadyCount = (vaultData['readyCount'] as num?)?.toInt() ?? 0;
      }
      if (bankData != null) {
        _bankBalance = (bankData['balance'] as num?)?.toInt() ?? 0;
      }
      _liveEventsCount = liveCount;
      _wsOnline = LiveWsService.instance.isConnected;
    });
  }

  void _resetZoom() {
    _transformCtrl.value = Matrix4.identity();
  }

  void _goToLandmark(_MapLandmark lm) {
    HapticFeedback.lightImpact();
    setState(() => _hoveredId = lm.id);
    widget.onNavigate(
      CitadelDestination(
        tabIndex: lm.tabIndex,
        subSegment: lm.subSegment,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    final isStaff = user?.isStaff == true;
    final landmarks = _kLandmarks
        .where((l) => !l.staffOnly || isStaff)
        .toList(growable: false);
    final bottomPad = MediaQuery.of(context).padding.bottom + 108;

    return IceBackground(
      child: SafeArea(
        bottom: false,
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          slivers: [
            CupertinoSliverRefreshControl(onRefresh: _loadTelemetry),
            SliverPadding(
              padding: EdgeInsets.fromLTRB(14, 10, 14, bottomPad),
              sliver: SliverList(
                delegate: SliverChildListDelegate([
                  _buildHeader(user?.glaci ?? 0, user?.shards ?? 0),
                  const SizedBox(height: 10),
                  _buildInteractiveMapWindow(landmarks),
                  const SizedBox(height: 12),
                  _buildQuickStatusStrip(user?.level ?? 1),
                  const SizedBox(height: 14),
                  const IceSectionHeader(
                    title: 'Porțile Citadelei',
                    subtitle: 'Atinge un reper pe hartă sau un slot pentru teleport',
                  ),
                  _buildPortalGrid(landmarks),
                ]),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader(int glaci, int shards) {
    return Row(
      children: [
        const RpgCrest(size: 36),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Flexible(
                    child: Text(
                      'CITADELA NORDULUI',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: headingStyle(
                        fontSize: 15,
                        color: IceColors.goldLight,
                        letterSpacing: 0.6,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Container(
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: _wsOnline ? IceColors.xpGreen : IceColors.emberWarn,
                      border: Border.all(color: IceColors.bevelDark, width: 1),
                    ),
                  ),
                ],
              ),
              Text(
                'X: 0  Z: 0  •  Tundra Boreală  •  SMP v4',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: monoStyle(
                  fontSize: 10,
                  color: IceColors.iceCyan,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 6),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: mcFieldDecoration(accent: IceColors.gold),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                '${formatCompactGlaci(glaci)} G',
                style: monoStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: IceColors.goldLight,
                ),
              ),
              Text(
                '$shards SH',
                style: monoStyle(
                  fontSize: 9,
                  color: IceColors.iceCyan,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildInteractiveMapWindow(List<_MapLandmark> landmarks) {
    return IceCard(
      padding: const EdgeInsets.all(6),
      borderColor: IceColors.iceCyan.withValues(alpha: 0.65),
      surfaceColor: IceColors.deepslate,
      elevated: true,
      showRivets: true,
      child: Column(
        children: [
          // Top cartography toolbar banner
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
            color: IceColors.slotBg,
            child: Row(
              children: [
                const Icon(
                  Icons.map_rounded,
                  size: 13,
                  color: IceColors.goldLight,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    'HARTA TĂRÂMULUI • ${landmarks.length} REPERE',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: pixelStyle(
                      fontSize: 8.5,
                      color: IceColors.goldLight,
                      letterSpacing: 0.35,
                    ),
                  ),
                ),
                if (_liveEventsCount > 0) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 5,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: IceColors.crimson.withValues(alpha: 0.2),
                      border: Border.all(color: IceColors.crimson, width: 1),
                    ),
                    child: Text(
                      '$_liveEventsCount LIVE',
                      style: pixelStyle(
                        fontSize: 7,
                        color: IceColors.crimson,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                ],
                if (_zoomed)
                  GestureDetector(
                    onTap: _resetZoom,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: IceColors.surfaceAlt,
                        border: Border.all(
                          color: IceColors.iceCyan,
                          width: 1,
                        ),
                      ),
                      child: Text(
                        'RESET',
                        style: pixelStyle(
                          fontSize: 7,
                          color: IceColors.iceCyan,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 5),
          // Interactive zoomable/pannable Nordic Citadel Map canvas
          Container(
            decoration: const BoxDecoration(
              border: Border(
                top: BorderSide(color: IceColors.bevelDark, width: 2),
                left: BorderSide(color: IceColors.bevelDark, width: 2),
                right: BorderSide(color: IceColors.bevelLight, width: 2),
                bottom: BorderSide(color: IceColors.bevelLight, width: 2),
              ),
            ),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final mapW = constraints.maxWidth;
                final mapH = (mapW * 1.04).clamp(310.0, 410.0);

                return SizedBox(
                  width: mapW,
                  height: mapH,
                  child: ClipRect(
                    child: InteractiveViewer(
                      transformationController: _transformCtrl,
                      minScale: 1.0,
                      maxScale: 2.6,
                      boundaryMargin: const EdgeInsets.all(24),
                      child: SizedBox(
                        width: mapW,
                        height: mapH,
                        child: Stack(
                          clipBehavior: Clip.none,
                          children: [
                            // Animated pixel-art Nordic Citadel terrain + walls + frost beacon
                            Positioned.fill(
                              child: AnimatedBuilder(
                                animation: _animCtrl,
                                builder: (_, __) => CustomPaint(
                                  painter: _NordicCitadelMapPainter(
                                    phase: _animCtrl.value,
                                    landmarks: landmarks,
                                  ),
                                ),
                              ),
                            ),
                            // Center Frost Beacon label pill
                            Positioned(
                              left: mapW * 0.50 - 52,
                              top: mapH * 0.50 + 18,
                              width: 104,
                              child: IgnorePointer(
                                child: Center(
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 5,
                                      vertical: 2,
                                    ),
                                    decoration: BoxDecoration(
                                      color: IceColors.bevelDark
                                          .withValues(alpha: 0.88),
                                      border: Border.all(
                                        color: IceColors.iceCyan,
                                        width: 1,
                                      ),
                                    ),
                                    child: Text(
                                      'FARUL DE GHEAȚĂ',
                                      textAlign: TextAlign.center,
                                      style: pixelStyle(
                                        fontSize: 6.2,
                                        color: IceColors.iceCyan,
                                        letterSpacing: 0.2,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            // Pixel compass rose top-left
                            Positioned(
                              left: 8,
                              top: 8,
                              child: IgnorePointer(
                                child: Container(
                                  width: 34,
                                  height: 34,
                                  decoration: BoxDecoration(
                                    color: IceColors.bevelDark
                                        .withValues(alpha: 0.82),
                                    border: Border.all(
                                      color: IceColors.gold
                                          .withValues(alpha: 0.8),
                                      width: 1.5,
                                    ),
                                  ),
                                  child: Stack(
                                    alignment: Alignment.center,
                                    children: [
                                      Positioned(
                                        top: 1,
                                        child: Text(
                                          'N',
                                          style: pixelStyle(
                                            fontSize: 7,
                                            color: IceColors.crimson,
                                          ),
                                        ),
                                      ),
                                      Positioned(
                                        bottom: 1,
                                        child: Text(
                                          'S',
                                          style: pixelStyle(
                                            fontSize: 6,
                                            color: IceColors.textMuted,
                                          ),
                                        ),
                                      ),
                                      Positioned(
                                        left: 2,
                                        child: Text(
                                          'V',
                                          style: pixelStyle(
                                            fontSize: 6,
                                            color: IceColors.textMuted,
                                          ),
                                        ),
                                      ),
                                      Positioned(
                                        right: 2,
                                        child: Text(
                                          'E',
                                          style: pixelStyle(
                                            fontSize: 6,
                                            color: IceColors.textMuted,
                                          ),
                                        ),
                                      ),
                                      Container(
                                        width: 5,
                                        height: 5,
                                        color: IceColors.goldLight,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            // Tappable Minecraft Landmark Pins
                            for (final lm in landmarks)
                              _buildMapPin(
                                landmark: lm,
                                mapW: mapW,
                                mapH: mapH,
                                badgeText: lm.id == 'vault' &&
                                        _vaultReadyCount > 0
                                    ? '$_vaultReadyCount'
                                    : null,
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 5),
          // Bottom hint legend
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'CIUPEȘTE PT. ZOOM • ATINGE PIN PT. TELEPORT',
                style: pixelStyle(
                  fontSize: 6.8,
                  color: IceColors.textMuted,
                  letterSpacing: 0.2,
                ),
              ),
              Text(
                '64x64 BLK',
                style: monoStyle(
                  fontSize: 9.5,
                  color: IceColors.iceCyan,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildMapPin({
    required _MapLandmark landmark,
    required double mapW,
    required double mapH,
    String? badgeText,
  }) {
    const pinW = 104.0;
    const pinH = 54.0;
    final left =
        (landmark.normPos.dx * mapW - pinW * 0.5).clamp(2.0, mapW - pinW - 2.0);
    final top =
        (landmark.normPos.dy * mapH - 28.0).clamp(2.0, mapH - pinH - 2.0);
    final isHovered = _hoveredId == landmark.id;

    return Positioned(
      left: left,
      top: top,
      width: pinW,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => setState(() => _hoveredId = landmark.id),
        onTapCancel: () => setState(() => _hoveredId = null),
        onTap: () => _goToLandmark(landmark),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                AnimatedScale(
                  duration: const Duration(milliseconds: 110),
                  scale: isHovered ? 1.1 : 1.0,
                  child: Container(
                    width: 30,
                    height: 30,
                    decoration: BoxDecoration(
                      color: IceColors.bevelDark,
                      border: Border.all(
                        color: isHovered
                            ? IceColors.selectorWhite
                            : landmark.accent,
                        width: 2,
                      ),
                    ),
                    child: Container(
                      color: Color.lerp(
                        IceColors.deepslate,
                        landmark.accent,
                        0.26,
                      ),
                      child: Icon(
                        landmark.icon,
                        size: 15,
                        color: isHovered
                            ? IceColors.selectorWhite
                            : landmark.accent,
                      ),
                    ),
                  ),
                ),
                // Slot index pip
                Positioned(
                  top: -5,
                  left: -5,
                  child: Container(
                    width: 13,
                    height: 13,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: IceColors.bevelDark,
                      border: Border.all(
                        color: IceColors.gold,
                        width: 1,
                      ),
                    ),
                    child: Text(
                      landmark.slotNum,
                      style: pixelStyle(
                        fontSize: 6.5,
                        color: IceColors.goldLight,
                      ),
                    ),
                  ),
                ),
                if (badgeText != null)
                  Positioned(
                    top: -6,
                    right: -8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 4,
                        vertical: 1,
                      ),
                      decoration: BoxDecoration(
                        color: IceColors.xpGreenDark,
                        border: Border.all(
                          color: IceColors.xpGreen,
                          width: 1.2,
                        ),
                      ),
                      child: Text(
                        badgeText,
                        style: monoStyle(
                          fontSize: 8.5,
                          fontWeight: FontWeight.w800,
                          color: IceColors.textPrimary,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            // Pixel pin pointer stem
            Container(
              width: 3,
              height: 4,
              color: IceColors.bevelDark,
            ),
            // Crisp pixel label banner
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
              decoration: BoxDecoration(
                color: IceColors.bevelDark.withValues(alpha: 0.92),
                border: Border.all(
                  color: isHovered
                      ? IceColors.selectorWhite
                      : landmark.accent.withValues(alpha: 0.85),
                  width: 1.2,
                ),
              ),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  landmark.title.toUpperCase(),
                  maxLines: 1,
                  style: pixelStyle(
                    fontSize: 6.4,
                    color: IceColors.textPrimary,
                    letterSpacing: 0.15,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildQuickStatusStrip(int level) {
    return Row(
      children: [
        Expanded(
          child: _statusTile(
            label: 'SEIF /CLAIM',
            value: '$_vaultReadyCount gata',
            accent: IceColors.gold,
            icon: CupertinoIcons.cube_box_fill,
            onTap: () => widget.onNavigate(
              const CitadelDestination(tabIndex: 2, subSegment: 3),
            ),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _statusTile(
            label: 'TREZORERIE',
            value: '${formatCompactGlaci(_bankBalance)} G',
            accent: IceColors.iceCyan,
            icon: Icons.account_balance_rounded,
            onTap: () => widget.onNavigate(
              const CitadelDestination(tabIndex: 2, subSegment: 2),
            ),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _statusTile(
            label: 'NIVEL EROU',
            value: 'LV. $level',
            accent: IceColors.xpGreen,
            icon: Icons.bolt_rounded,
            onTap: () => widget.onNavigate(
              const CitadelDestination(tabIndex: 1),
            ),
          ),
        ),
      ],
    );
  }

  Widget _statusTile({
    required String label,
    required String value,
    required Color accent,
    required IconData icon,
    required VoidCallback onTap,
  }) {
    return IceCard(
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
      borderColor: accent.withValues(alpha: 0.7),
      showRivets: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 12, color: accent),
              const SizedBox(width: 4),
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: pixelStyle(
                    fontSize: 6.5,
                    color: IceColors.textMuted,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: monoStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              color: accent,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPortalGrid(List<_MapLandmark> landmarks) {
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: landmarks.length,
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 8,
        mainAxisSpacing: 8,
        childAspectRatio: 2.35,
      ),
      itemBuilder: (context, idx) {
        final lm = landmarks[idx];
        final vaultBadge =
            lm.id == 'vault' && _vaultReadyCount > 0 ? '$_vaultReadyCount' : null;
        return IceCard(
          onTap: () => _goToLandmark(lm),
          padding: const EdgeInsets.all(8),
          borderColor: lm.accent.withValues(alpha: 0.65),
          showRivets: false,
          child: Row(
            children: [
              McSlot(
                size: 40,
                slotNumber: lm.slotNum,
                stackCount: vaultBadge,
                stackColor: IceColors.xpGreen,
                accentColor: lm.accent,
                showRarityBar: true,
                padding: EdgeInsets.zero,
                child: Icon(lm.icon, size: 18, color: lm.accent),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      lm.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: pixelStyle(
                        fontSize: 7.5,
                        color: IceColors.textPrimary,
                        letterSpacing: 0.15,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      lm.subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: bodyStyle(
                        fontSize: 10.5,
                        color: IceColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

/// Rich pixel-art **Nordic Minecraft Citadel Map** CustomPainter:
/// - Snowy tundra tiled ground with subtle biome dither
/// - Winding frozen river with blue-ice highlights & wooden pixel bridges
/// - Deepslate outer mountain ridges
/// - Cobblestone paths connecting every landmark to the central courtyard
/// - Central crenellated Deepslate Citadel walls & 4 corner lantern towers
/// - Pulsing Glacial Frost Beacon at `(0.50, 0.50)`
/// - Tiny Minecraft pixel buildings at each landmark coordinate
/// - Drifting animated pixel snowflakes
class _NordicCitadelMapPainter extends CustomPainter {
  final double phase;
  final List<_MapLandmark> landmarks;

  const _NordicCitadelMapPainter({
    required this.phase,
    required this.landmarks,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    const cols = 32;
    const rows = 32;
    final tw = w / cols;
    final th = h / rows;

    // 1. Base snowy tundra & biome tiles (chunky Minecraft pixel blocks!)
    for (int r = 0; r < rows; r++) {
      for (int c = 0; c < cols; c++) {
        final hash = ((c * 374761393) ^ (r * 668265263)).abs();
        Color tileColor;

        // Northern deepslate mountains ridge
        final isNorthRidge = r <= 2 ||
            (r == 3 && (c < 7 || c > 24)) ||
            (r == 4 && (c < 4 || c > 27));
        // Outer forest edge snow
        final isEdgeSnow = c == 0 || c == cols - 1 || r == rows - 1;

        if (isNorthRidge) {
          tileColor = (hash % 3 == 0)
              ? const Color(0xFF394256)
              : (hash % 2 == 0)
                  ? const Color(0xFF283040)
                  : const Color(0xFF1F2533);
          // Snow caps on ridge peaks
          if (r == 0 || (r == 1 && hash % 2 == 0)) {
            tileColor = const Color(0xFFCDE0EE);
          }
        } else if (isEdgeSnow) {
          tileColor = const Color(0xFF8CA6BD);
        } else if (hash % 13 == 0) {
          tileColor = const Color(0xFFBCCEE0);
        } else if (hash % 5 == 0) {
          tileColor = const Color(0xFFCFDFEE);
        } else {
          tileColor = const Color(0xFFDAE8F4);
        }

        // Subtle dark shading near south/east edges for atmospheric depth
        if (r > 27 && !isNorthRidge) {
          tileColor = Color.lerp(tileColor, const Color(0xFF5D7894), 0.25)!;
        }

        canvas.drawRect(
          Rect.fromLTWH(c * tw, r * th, tw + 0.4, th + 0.4),
          Paint()..color = tileColor,
        );
      }
    }

    // 2. Winding Frozen River cutting east-to-west south of the Citadel
    final riverCells = <(int, int)>[];
    for (int c = 0; c < cols; c++) {
      final centerR =
          (18.5 + math.sin(c * 0.27) * 2.2 + math.cos(c * 0.14) * 1.1).round();
      for (int dr = -1; dr <= 1; dr++) {
        final r = centerR + dr;
        if (r >= 0 && r < rows) {
          riverCells.add((c, r));
          final isCenter = dr == 0;
          final riverColor = isCenter
              ? const Color(0xFF4F9ED1)
              : ((c + r).isEven
                  ? const Color(0xFF79BCE8)
                  : const Color(0xFF9ED4F4));
          canvas.drawRect(
            Rect.fromLTWH(c * tw, r * th, tw + 0.4, th + 0.4),
            Paint()..color = riverColor,
          );
          // Crisp pixel ice shine glint
          if (isCenter && (c + r) % 4 == 0) {
            canvas.drawRect(
              Rect.fromLTWH(c * tw + tw * 0.2, r * th + th * 0.2, tw * 0.6, th * 0.22),
              Paint()..color = const Color(0xFFD9F2FF),
            );
          }
        }
      }
    }

    // Frozen side pond north-west for extra world richness
    for (int r = 6; r <= 9; r++) {
      for (int c = 3; c <= 6; c++) {
        if ((r == 6 && c == 6) || (r == 9 && c == 3)) continue;
        canvas.drawRect(
          Rect.fromLTWH(c * tw, r * th, tw + 0.4, th + 0.4),
          Paint()
            ..color = (r + c).isEven
                ? const Color(0xFF69B2E0)
                : const Color(0xFF98CEF0),
        );
      }
    }

    // 3. Cobblestone pixel pathways linking the Citadel center to all landmarks
    final pathDark = Paint()..color = const Color(0xFF4E5768);
    final pathLight = Paint()..color = const Color(0xFF7A8599);
    const centerNorm = Offset(0.50, 0.50);

    for (final lm in landmarks) {
      final start = Offset(centerNorm.dx * w, centerNorm.dy * h);
      final end = Offset(lm.normPos.dx * w, lm.normPos.dy * h);
      const steps = 22;
      for (int i = 0; i <= steps; i++) {
        final t = i / steps;
        final px = start.dx + (end.dx - start.dx) * t;
        final py = start.dy + (end.dy - start.dy) * t;
        final gx = (px / tw).floor();
        final gy = (py / th).floor();

        final overRiver = riverCells.contains((gx, gy));
        if (overRiver) {
          // Draw wooden spruce plank bridge over frozen river!
          canvas.drawRect(
            Rect.fromLTWH(gx * tw - 1, gy * th - 1, tw + 2, th + 2),
            Paint()..color = const Color(0xFF5D3A21),
          );
          canvas.drawRect(
            Rect.fromLTWH(gx * tw, gy * th + 1, tw, th - 2),
            Paint()..color = const Color(0xFF8C5B35),
          );
        } else {
          canvas.drawRect(
            Rect.fromLTWH(gx * tw, gy * th, tw + 0.3, th + 0.3),
            i.isEven ? pathLight : pathDark,
          );
        }
      }
    }

    // 4. Pixel Spruce Taiga pine trees scattered safely off roads
    const treeCoords = <(int, int)>[
      (2, 10), (4, 12), (2, 23), (5, 25), (3, 28), (11, 27), (10, 29),
      (21, 27), (22, 29), (28, 23), (29, 25), (27, 28), (28, 10), (26, 9),
      (10, 6), (12, 5), (20, 5), (22, 7), (7, 15), (24, 16), (13, 24),
      (19, 24), (29, 13), (1, 16),
    ];
    for (final (tc, tr) in treeCoords) {
      final tx = tc * tw;
      final ty = tr * th;
      // Tree shadow
      canvas.drawRect(
        Rect.fromLTWH(tx + 1, ty + th * 0.4, tw * 1.1, th * 0.75),
        Paint()..color = const Color(0x380E1118),
      );
      // Dark pine leaves
      canvas.drawRect(
        Rect.fromLTWH(tx - tw * 0.1, ty - th * 0.25, tw * 1.2, th * 1.05),
        Paint()..color = const Color(0xFF194231),
      );
      // Mid spruce pixel crown
      canvas.drawRect(
        Rect.fromLTWH(tx + tw * 0.08, ty - th * 0.55, tw * 0.85, th * 0.8),
        Paint()..color = const Color(0xFF286349),
      );
      // Snow cap pixels
      canvas.drawRect(
        Rect.fromLTWH(tx + tw * 0.18, ty - th * 0.65, tw * 0.64, th * 0.35),
        Paint()..color = const Color(0xFFF0F7FC),
      );
    }

    // 5. Central **Deepslate Citadel Fortress** at (16, 16)
    final cx = cols * 0.5 * tw;
    final cy = rows * 0.5 * th;
    final fortHalf = tw * 4.5;
    final fortRect = Rect.fromCenter(
      center: Offset(cx, cy),
      width: fortHalf * 2,
      height: fortHalf * 2,
    );

    // Fortress drop shadow on snow
    canvas.drawRect(
      fortRect.shift(const Offset(4, 5)),
      Paint()..color = const Color(0x55090B10),
    );
    // Outer dark stone border
    canvas.drawRect(fortRect, Paint()..color = IceColors.bevelDark);
    // Deepslate thick wall fill
    canvas.drawRect(
      fortRect.deflate(2),
      Paint()..color = const Color(0xFF2A3142),
    );
    // Crenellation battlements along all 4 walls
    final merlon = Paint()..color = const Color(0xFF47526B);
    for (int i = -4; i <= 4; i += 2) {
      final mx = cx + i * tw - tw * 0.4;
      final my = cy + i * th - th * 0.4;
      canvas.drawRect(
        Rect.fromLTWH(mx, fortRect.top + 1, tw * 0.85, th * 0.55),
        merlon,
      );
      canvas.drawRect(
        Rect.fromLTWH(mx, fortRect.bottom - th * 0.55 - 1, tw * 0.85, th * 0.55),
        merlon,
      );
      canvas.drawRect(
        Rect.fromLTWH(fortRect.left + 1, my, tw * 0.55, th * 0.85),
        merlon,
      );
      canvas.drawRect(
        Rect.fromLTWH(fortRect.right - tw * 0.55 - 1, my, tw * 0.55, th * 0.85),
        merlon,
      );
    }

    // Inner blue-ice courtyard floor
    final courtRect = fortRect.deflate(tw * 1.15);
    canvas.drawRect(courtRect, Paint()..color = const Color(0xFF151C28));
    canvas.drawRect(
      courtRect.deflate(2),
      Paint()..color = const Color(0xFF2A5B84),
    );
    // Checkered packed-ice floor tiles
    for (int r = 0; r < 5; r++) {
      for (int c = 0; c < 5; c++) {
        if ((r + c).isOdd) {
          final tileW = (courtRect.width - 4) / 5;
          final tileH = (courtRect.height - 4) / 5;
          canvas.drawRect(
            Rect.fromLTWH(
              courtRect.left + 2 + c * tileW,
              courtRect.top + 2 + r * tileH,
              tileW,
              tileH,
            ),
            Paint()..color = const Color(0xFF3E7CAD),
          );
        }
      }
    }

    // 4 Corner Citadel Watchtowers with warm amber lanterns
    final towers = [
      Offset(fortRect.left, fortRect.top),
      Offset(fortRect.right, fortRect.top),
      Offset(fortRect.left, fortRect.bottom),
      Offset(fortRect.right, fortRect.bottom),
    ];
    for (final t in towers) {
      final tRect = Rect.fromCenter(center: t, width: tw * 1.85, height: th * 1.85);
      canvas.drawRect(tRect, Paint()..color = IceColors.bevelDark);
      canvas.drawRect(
        tRect.deflate(2),
        Paint()..color = const Color(0xFF3B4457),
      );
      canvas.drawRect(
        tRect.deflate(tw * 0.55),
        Paint()..color = IceColors.goldLight,
      );
    }

    // 6. Subtle pixel building footprints right beneath each landmark pin
    for (final lm in landmarks) {
      final lx = lm.normPos.dx * w;
      final ly = lm.normPos.dy * h + 6;
      final bRect = Rect.fromCenter(
        center: Offset(lx, ly),
        width: tw * 2.6,
        height: th * 1.8,
      );
      canvas.drawRect(
        bRect.shift(const Offset(2, 2)),
        Paint()..color = const Color(0x55090B10),
      );
      canvas.drawRect(bRect, Paint()..color = IceColors.bevelDark);
      canvas.drawRect(
        bRect.deflate(1.5),
        Paint()..color = Color.lerp(IceColors.deepslate, lm.accent, 0.35)!,
      );
      // Tiny window glow pixels
      canvas.drawRect(
        Rect.fromLTWH(bRect.left + 4, bRect.center.dy - 1, 4, 4),
        Paint()..color = IceColors.goldLight,
      );
      canvas.drawRect(
        Rect.fromLTWH(bRect.right - 8, bRect.center.dy - 1, 4, 4),
        Paint()..color = IceColors.goldLight,
      );
    }

    // 7. Pulsing Central **Glacial Frost Beacon**
    final pulse1 = (phase * 2) % 1.0;
    final pulse2 = (phase * 2 + 0.5) % 1.0;
    for (final p in [pulse1, pulse2]) {
      final r = tw * (0.9 + p * 3.1);
      canvas.drawRect(
        Rect.fromCenter(center: Offset(cx, cy), width: r * 2, height: r * 2),
        Paint()
          ..color = IceColors.iceCyan.withValues(alpha: (1.0 - p) * 0.58)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.0,
      );
    }
    // Beacon pyramid base + bright diamond core
    canvas.drawRect(
      Rect.fromCenter(center: Offset(cx, cy), width: tw * 1.8, height: th * 1.8),
      Paint()..color = IceColors.bevelDark,
    );
    canvas.drawRect(
      Rect.fromCenter(center: Offset(cx, cy), width: tw * 1.4, height: th * 1.4),
      Paint()..color = const Color(0xFF9CD7FF),
    );
    canvas.drawRect(
      Rect.fromCenter(center: Offset(cx, cy), width: tw * 0.8, height: th * 0.8),
      Paint()..color = Colors.white,
    );

    // 8. Subtle Minecraft chunk grid lines (every 4 tiles)
    final gridPaint = Paint()
      ..color = IceColors.bevelDark.withValues(alpha: 0.14)
      ..strokeWidth = 0.8;
    for (int i = 4; i < cols; i += 4) {
      canvas.drawLine(Offset(i * tw, 0), Offset(i * tw, h), gridPaint);
      canvas.drawLine(Offset(0, i * th), Offset(w, i * th), gridPaint);
    }

    // 9. Animated drifting pixel snowflakes (tiny crisp squares!)
    final snowPaint = Paint()..color = Colors.white.withValues(alpha: 0.72);
    for (int i = 0; i < 18; i++) {
      final seedX = ((i * 73) % 100) / 100.0;
      final seedY = ((i * 41) % 100) / 100.0;
      final speed = (i % 3 == 0) ? 1.0 : (i % 2 == 0 ? 0.65 : 0.45);
      final fx = ((seedX + phase * 0.18 * speed) % 1.0) * w;
      final fy = ((seedY + phase * speed) % 1.0) * h;
      final s = (i % 4 == 0) ? 3.0 : 2.0;
      canvas.drawRect(Rect.fromLTWH(fx, fy, s, s), snowPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _NordicCitadelMapPainter oldDelegate) {
    return oldDelegate.phase != phase || oldDelegate.landmarks != landmarks;
  }
}
