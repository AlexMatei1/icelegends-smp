import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/auth_provider.dart';
import '../core/theme.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  ServerInfo? _server;
  bool _loadingServer = true;
  bool _claimingDaily = false;
  bool _copiedIp = false;
  Timer? _copyTimer;
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    _loadServer();
    _pollTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => _loadServer(silent: true),
    );
  }

  @override
  void dispose() {
    _copyTimer?.cancel();
    _pollTimer?.cancel();
    super.dispose();
  }

  Future<void> _loadServer({bool silent = false}) async {
    if (!silent && mounted) {
      setState(() => _loadingServer = true);
    }
    try {
      final info = await ref.read(apiProvider).server();
      if (!mounted) return;
      setState(() {
        _server = info;
        _loadingServer = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingServer = false);
    }
  }

  Future<void> _handleRefresh() async {
    HapticFeedback.lightImpact();
    await Future.wait([
      _loadServer(silent: true),
      ref.read(authProvider.notifier).refreshMe(),
    ]);
  }

  Future<void> _copyIp() async {
    final ip = _server?.ip ?? 'mc.ice4legends.com';
    await Clipboard.setData(ClipboardData(text: ip));
    HapticFeedback.selectionClick();
    if (!mounted) return;
    setState(() => _copiedIp = true);
    showLunarToast(context, 'IP copiat: $ip');
    _copyTimer?.cancel();
    _copyTimer = Timer(const Duration(seconds: 2), () {
      if (mounted) setState(() => _copiedIp = false);
    });
  }

  Future<void> _claimDaily(UserModel user) async {
    if (user.dailyClaimed || _claimingDaily) return;
    setState(() => _claimingDaily = true);
    try {
      final result = await ref.read(apiProvider).claimDaily();
      ref.read(authProvider.notifier).updateUser(result.user);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      showLunarToast(
        context,
        'Recompensă zilnică revendicată: +${formatNumber(result.reward)} coins.',
      );
      unawaited(_loadServer(silent: true));
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _claimingDaily = false);
    }
  }

  void _openVault() {
    HapticFeedback.selectionClick();
    ref.read(selectedTabProvider.notifier).state = 2;
    ref.read(vaultSheetRequestProvider.notifier).state++;
  }

  Future<void> _confirmLogout() async {
    final confirmed = await showCupertinoDialog<bool>(
      context: context,
      builder: (ctx) => CupertinoAlertDialog(
        title: const Text('Deconectare'),
        content: const Text('Vrei să ieși din contul IceLegends?'),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Anulează'),
          ),
          CupertinoDialogAction(
            isDestructiveAction: true,
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Ieșire'),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      await ref.read(authProvider.notifier).logout();
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    if (user == null) {
      return const Center(
        child: CupertinoActivityIndicator(color: LunarColors.ice),
      );
    }

    final roleStyle = RoleStyle.of(user.role);
    final rpgClassDef = RpgCatalog.byId(user.rpgClass);
    final server = _server;
    final serverIp = server?.ip ?? 'mc.ice4legends.com';
    final serverVersion = server?.version ?? 'Paper 26.1.2';
    final serverOnline = server?.online ?? true;
    final playersOnline = server?.playersOnline ?? 0;
    final maxPlayers = server?.maxPlayers ?? 100;
    final tps = (server?.tps ?? 20.0).toStringAsFixed(1);
    final activities = server?.recentActivity ?? const <ActivityItem>[];
    final xpPct = (user.xpProgress * 100).round();

    return Scaffold(
      backgroundColor: LunarColors.base,
      body: SafeArea(
        bottom: false,
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          slivers: [
            CupertinoSliverRefreshControl(
              onRefresh: _handleRefresh,
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              sliver: SliverList.list(
                children: [
                  _TopHeader(
                    coins: user.coins,
                    onLogout: _confirmLogout,
                  ),
                  const SizedBox(height: 16),
                  _LunarHeroCard(
                    serverName: (server?.name ?? 'IceLegends SMP').toUpperCase(),
                    serverIp: serverIp,
                    serverVersion: serverVersion,
                    online: serverOnline,
                    playersOnline: playersOnline,
                    maxPlayers: maxPlayers,
                    tps: tps,
                    username: user.username,
                    copiedIp: _copiedIp,
                    dailyClaimed: user.dailyClaimed,
                    claimingDaily: _claimingDaily,
                    onCopyIp: _copyIp,
                    onClaimDaily: () => _claimDaily(user),
                  ),
                  const SizedBox(height: 16),
                  LunarCard(
                    padding: const EdgeInsets.all(18),
                    radius: 18,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Profilul tău',
                              style: LunarTheme.display(
                                size: 16,
                                weight: FontWeight.w600,
                              ),
                            ),
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                if (rpgClassDef != null) ...[
                                  LunarPill(
                                    label: rpgClassDef.name,
                                    backgroundColor:
                                        LunarColors.ice.withValues(alpha: 0.10),
                                    borderColor:
                                        LunarColors.ice.withValues(alpha: 0.24),
                                    textColor: LunarColors.iceLight,
                                    fontSize: 10.5,
                                  ),
                                  const SizedBox(width: 6),
                                ],
                                LunarPill(
                                  label: roleStyle.label,
                                  backgroundColor: roleStyle.backgroundColor,
                                  borderColor: roleStyle.borderColor,
                                  textColor: roleStyle.textColor,
                                  fontSize: 10.5,
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Row(
                          children: [
                            PlayerAvatar(
                              username: user.username,
                              size: 48,
                              radius: 12,
                            ),
                            const SizedBox(width: 13),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          user.username,
                                          overflow: TextOverflow.ellipsis,
                                          style: LunarTheme.display(
                                            size: 18,
                                            weight: FontWeight.w600,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Container(
                                        width: 8,
                                        height: 8,
                                        decoration: BoxDecoration(
                                          color: user.online
                                              ? LunarColors.online
                                              : LunarColors.textSubtle,
                                          shape: BoxShape.circle,
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    user.online
                                        ? 'Conectat pe server'
                                        : 'Offline în Minecraft',
                                    style: LunarTheme.body(
                                      size: 12,
                                      color: LunarColors.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 18),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            RichText(
                              text: TextSpan(
                                style: LunarTheme.body(
                                  size: 12,
                                  weight: FontWeight.w500,
                                  color: LunarColors.textPrimary,
                                ),
                                children: [
                                  const TextSpan(text: 'Nivel '),
                                  TextSpan(
                                    text: '${user.level}',
                                    style: LunarTheme.mono(
                                      size: 12,
                                      weight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Text(
                              '${formatNumber(user.xp)} XP ($xpPct%)',
                              style: LunarTheme.mono(
                                size: 11.5,
                                color: LunarColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(999),
                          child: Container(
                            height: 8,
                            color: LunarColors.base,
                            alignment: Alignment.centerLeft,
                            child: FractionallySizedBox(
                              widthFactor: user.xpProgress.clamp(0.04, 1.0),
                              child: Container(
                                decoration: BoxDecoration(
                                  color: LunarColors.ice,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 16),
                        Divider(height: 1, color: LunarColors.divider),
                        _ProfileMetricRow(
                          icon: CupertinoIcons.money_dollar_circle,
                          label: 'Balanță',
                          value: '${formatNumber(user.coins)} coins',
                          useMono: true,
                        ),
                        Divider(height: 1, color: LunarColors.divider),
                        _ProfileMetricRow(
                          icon: CupertinoIcons.shield,
                          label: 'Clan',
                          value: user.clanName ?? 'Fără clan',
                          mutedValue: user.clanName == null,
                        ),
                        Divider(height: 1, color: LunarColors.divider),
                        _ProfileMetricRow(
                          icon: CupertinoIcons.clock,
                          label: 'Timp jucat',
                          value: '${formatHours(user.playtimeHours)} ore',
                          useMono: true,
                        ),
                        Divider(height: 1, color: LunarColors.divider),
                        _ProfileMetricRow(
                          icon: CupertinoIcons.sparkles,
                          label: 'Skill Points',
                          value: '${user.skillPoints} SP',
                          useMono: true,
                          accentValue: user.skillPoints > 0,
                        ),
                        const SizedBox(height: 12),
                        LunarCard(
                          onTap: _openVault,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 12,
                          ),
                          radius: 13,
                          color: user.vaultCount > 0
                              ? LunarColors.ice.withValues(alpha: 0.10)
                              : LunarColors.base.withValues(alpha: 0.65),
                          borderColor: user.vaultCount > 0
                              ? LunarColors.ice.withValues(alpha: 0.30)
                              : LunarColors.border,
                          child: Row(
                            children: [
                              Icon(
                                CupertinoIcons.cube_box,
                                size: 18,
                                color: user.vaultCount > 0
                                    ? LunarColors.ice
                                    : LunarColors.textSubtle,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Seif /claim',
                                      style: LunarTheme.body(
                                        size: 13.5,
                                        weight: FontWeight.w600,
                                        color: LunarColors.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(height: 1),
                                    Text(
                                      user.vaultCount > 0
                                          ? '${user.vaultCount} ${user.vaultCount == 1 ? 'item pregătit' : 'iteme pregătite'} pentru livrare'
                                          : 'Niciun item în așteptare',
                                      style: LunarTheme.body(
                                        size: 12,
                                        color: LunarColors.textMuted,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const Icon(
                                CupertinoIcons.chevron_right,
                                size: 16,
                                color: LunarColors.textSubtle,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  LunarCard(
                    padding: const EdgeInsets.all(18),
                    radius: 18,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              children: [
                                const Icon(
                                  CupertinoIcons.waveform_path_ecg,
                                  size: 17,
                                  color: LunarColors.ice,
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  'Activitate Live',
                                  style: LunarTheme.display(
                                    size: 16,
                                    weight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ),
                            Text(
                              'Auto 30s',
                              style: LunarTheme.mono(
                                size: 10.5,
                                color: LunarColors.textSubtle,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        if (_loadingServer && activities.isEmpty)
                          const Padding(
                            padding: EdgeInsets.symmetric(vertical: 28),
                            child: Center(
                              child: CupertinoActivityIndicator(
                                color: LunarColors.ice,
                              ),
                            ),
                          )
                        else if (activities.isEmpty)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 16,
                              vertical: 28,
                            ),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: LunarColors.border),
                            ),
                            child: Column(
                              children: [
                                const Icon(
                                  CupertinoIcons.clock,
                                  size: 20,
                                  color: LunarColors.textSubtle,
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  'Încă nu există evenimente recente.',
                                  style: LunarTheme.body(
                                    size: 13,
                                    color: LunarColors.textMuted,
                                  ),
                                ),
                              ],
                            ),
                          )
                        else
                          for (var i = 0; i < activities.length; i++) ...[
                            if (i > 0)
                              Divider(height: 1, color: LunarColors.divider),
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 11),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Padding(
                                    padding: const EdgeInsets.only(top: 6),
                                    child: Container(
                                      width: 6,
                                      height: 6,
                                      decoration: BoxDecoration(
                                        color: LunarColors.ice
                                            .withValues(alpha: 0.72),
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 11),
                                  Expanded(
                                    child: Text(
                                      activities[i].text,
                                      style: LunarTheme.body(
                                        size: 13,
                                        color: LunarColors.textSecondary,
                                        height: 1.4,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Text(
                                    formatRelativeTime(activities[i].createdAt),
                                    style: LunarTheme.mono(
                                      size: 11,
                                      color: LunarColors.textSubtle,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                      ],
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

class _TopHeader extends StatelessWidget {
  const _TopHeader({required this.coins, required this.onLogout});

  final int coins;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        const LunarBrandMark(size: 32),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            'Acasă',
            style: LunarTheme.display(size: 20, weight: FontWeight.w700),
          ),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
          decoration: BoxDecoration(
            color: LunarColors.surface,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: LunarColors.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                CupertinoIcons.circle_fill,
                size: 8,
                color: LunarColors.ice,
              ),
              const SizedBox(width: 6),
              Text(
                formatNumber(coins),
                style: LunarTheme.mono(
                  size: 12,
                  weight: FontWeight.w600,
                  color: LunarColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        GestureDetector(
          onTap: onLogout,
          behavior: HitTestBehavior.opaque,
          child: Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: LunarColors.surface,
              shape: BoxShape.circle,
              border: Border.all(color: LunarColors.border),
            ),
            child: const Icon(
              CupertinoIcons.square_arrow_right,
              size: 16,
              color: LunarColors.textMuted,
            ),
          ),
        ),
      ],
    );
  }
}

class _LunarHeroCard extends StatelessWidget {
  const _LunarHeroCard({
    required this.serverName,
    required this.serverIp,
    required this.serverVersion,
    required this.online,
    required this.playersOnline,
    required this.maxPlayers,
    required this.tps,
    required this.username,
    required this.copiedIp,
    required this.dailyClaimed,
    required this.claimingDaily,
    required this.onCopyIp,
    required this.onClaimDaily,
  });

  final String serverName;
  final String serverIp;
  final String serverVersion;
  final bool online;
  final int playersOnline;
  final int maxPlayers;
  final String tps;
  final String username;
  final bool copiedIp;
  final bool dailyClaimed;
  final bool claimingDaily;
  final VoidCallback onCopyIp;
  final VoidCallback onClaimDaily;

  @override
  Widget build(BuildContext context) {
    final bodyUrl =
        'https://mc-heads.net/body/${Uri.encodeComponent(username)}/140';

    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: Container(
        decoration: BoxDecoration(
          color: LunarColors.heroTop,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: LunarColors.border, width: 1),
        ),
        child: Stack(
          children: [
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: RadialGradient(
                    center: const Alignment(0.75, -0.7),
                    radius: 1.0,
                    colors: [
                      LunarColors.ice.withValues(alpha: 0.12),
                      LunarColors.heroTop.withValues(alpha: 0.0),
                    ],
                  ),
                ),
              ),
            ),
            const Positioned.fill(
              child: CustomPaint(painter: _MountainBackdropPainter()),
            ),
            Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [
                                LunarPill(
                                  label: online ? 'Online' : 'Offline',
                                  dotColor: online
                                      ? LunarColors.online
                                      : LunarColors.textSubtle,
                                  textColor: LunarColors.textPrimary,
                                  backgroundColor:
                                      LunarColors.base.withValues(alpha: 0.65),
                                  fontSize: 10.5,
                                ),
                                LunarPill(
                                  label: '$playersOnline/$maxPlayers · $tps TPS',
                                  useMono: true,
                                  textColor: LunarColors.textMuted,
                                  backgroundColor:
                                      LunarColors.base.withValues(alpha: 0.65),
                                  fontSize: 10,
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            Text(
                              serverName,
                              style: LunarTheme.display(
                                size: 28,
                                weight: FontWeight.w700,
                                letterSpacing: -0.7,
                                height: 1.05,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              '$serverVersion · Survival RPG modern, economie și seif instant.',
                              style: LunarTheme.body(
                                size: 12.5,
                                color: LunarColors.textMuted,
                                height: 1.4,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 10),
                      SizedBox(
                        width: 68,
                        height: 112,
                        child: CachedNetworkImage(
                          imageUrl: bodyUrl,
                          fit: BoxFit.contain,
                          placeholder: (_, __) => Align(
                            alignment: Alignment.topCenter,
                            child: PlayerAvatar(
                              username: username,
                              size: 56,
                              radius: 14,
                            ),
                          ),
                          errorWidget: (_, __, ___) => Align(
                            alignment: Alignment.topCenter,
                            child: PlayerAvatar(
                              username: username,
                              size: 56,
                              radius: 14,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  LunarButton(
                    label: copiedIp ? 'IP COPIAT · $serverIp' : 'COPIAZĂ IP · $serverIp',
                    icon: copiedIp
                        ? CupertinoIcons.checkmark_alt
                        : CupertinoIcons.doc_on_doc,
                    variant: LunarButtonVariant.primary,
                    expand: true,
                    height: 44,
                    fontSize: 12.5,
                    onPressed: onCopyIp,
                  ),
                  const SizedBox(height: 10),
                  LunarButton(
                    label: dailyClaimed
                        ? 'DAILY REVENDICAT'
                        : 'REVENDICĂ DAILY (+500)',
                    icon: dailyClaimed
                        ? CupertinoIcons.checkmark_circle
                        : CupertinoIcons.gift,
                    variant: dailyClaimed
                        ? LunarButtonVariant.secondary
                        : LunarButtonVariant.iceTint,
                    loading: claimingDaily,
                    expand: true,
                    height: 44,
                    fontSize: 12.5,
                    onPressed: dailyClaimed ? null : onClaimDaily,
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

class _MountainBackdropPainter extends CustomPainter {
  const _MountainBackdropPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final back = Path()
      ..moveTo(0, h)
      ..lineTo(0, h * 0.72)
      ..lineTo(w * 0.18, h * 0.50)
      ..lineTo(w * 0.36, h * 0.66)
      ..lineTo(w * 0.58, h * 0.42)
      ..lineTo(w * 0.82, h * 0.60)
      ..lineTo(w, h * 0.48)
      ..lineTo(w, h)
      ..close();
    canvas.drawPath(back, Paint()..color = LunarColors.ice.withValues(alpha: 0.035));

    final front = Path()
      ..moveTo(0, h)
      ..lineTo(0, h * 0.82)
      ..lineTo(w * 0.24, h * 0.64)
      ..lineTo(w * 0.48, h * 0.78)
      ..lineTo(w * 0.74, h * 0.58)
      ..lineTo(w, h * 0.72)
      ..lineTo(w, h)
      ..close();
    canvas.drawPath(front, Paint()..color = Colors.white.withValues(alpha: 0.025));
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

class _ProfileMetricRow extends StatelessWidget {
  const _ProfileMetricRow({
    required this.icon,
    required this.label,
    required this.value,
    this.useMono = false,
    this.mutedValue = false,
    this.accentValue = false,
  });

  final IconData icon;
  final String label;
  final String value;
  final bool useMono;
  final bool mutedValue;
  final bool accentValue;

  @override
  Widget build(BuildContext context) {
    final valueColor = accentValue
        ? LunarColors.iceLight
        : (mutedValue ? LunarColors.textSubtle : LunarColors.textPrimary);

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          Icon(icon, size: 16, color: LunarColors.textSubtle),
          const SizedBox(width: 10),
          Text(
            label,
            style: LunarTheme.body(size: 13.5, color: LunarColors.textMuted),
          ),
          const Spacer(),
          Text(
            value,
            style: useMono
                ? LunarTheme.mono(
                    size: 13,
                    weight: FontWeight.w600,
                    color: valueColor,
                  )
                : LunarTheme.body(
                    size: 13.5,
                    weight: FontWeight.w500,
                    color: valueColor,
                  ),
          ),
        ],
      ),
    );
  }
}
