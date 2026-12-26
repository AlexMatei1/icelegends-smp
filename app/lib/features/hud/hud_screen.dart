import 'dart:math' as math;
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class HudScreen extends ConsumerStatefulWidget {
  const HudScreen({super.key});

  @override
  ConsumerState<HudScreen> createState() => _HudScreenState();
}

class _HudScreenState extends ConsumerState<HudScreen> {
  bool _loading = true;
  bool _claimingCourier = false;
  bool _generatingLink = false;

  int _bankBalance = 0;
  int _bankTier = 1;
  String _bankTierName = 'Seif Boreal';
  int _vaultReadyCount = 0;
  int _portfolioValue = 0;

  int _huntsWon = 0;
  int _auctionsWon = 0;
  int _extractorsLevelSum = 0;
  int _tradeVolume = 0;
  int _codexRank = 0;

  List<Map<String, dynamic>> _ledger = const [];
  int _unreadNotifications = 0;

  @override
  void initState() {
    super.initState();
    _loadHudData();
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

  Future<void> _loadHudData() async {
    final user = ref.read(authProvider).valueOrNull;
    if (user == null) return;

    try {
      await ref.read(authProvider.notifier).refreshMe();
      final results = await Future.wait<Map<String, dynamic>?>([
        _safeGet('/api/bank'),
        _safeGet('/api/vault', queryParameters: {'status': 'ready'}),
        _safeGet('/api/stocks/portfolio'),
        _safeGet('/api/codex/${user.username}'),
        _safeGet('/api/me/ledger', queryParameters: {'limit': 8}),
        _safeGet(
          '/api/me/notifications',
          queryParameters: {'unreadOnly': 'true', 'limit': 10},
        ),
      ]);

      final bankData = results[0];
      final vaultData = results[1];
      final portfolioData = results[2];
      final codexData = results[3];
      final ledgerData = results[4];
      final notifData = results[5];

      if (!mounted) return;
      setState(() {
        if (bankData != null) {
          _bankBalance = (bankData['balance'] as num?)?.toInt() ?? 0;
          _bankTier = (bankData['tier'] as num?)?.toInt() ?? 1;
          _bankTierName = bankData['tierName']?.toString() ?? 'Seif Boreal';
        }
        if (vaultData != null) {
          _vaultReadyCount = (vaultData['readyCount'] as num?)?.toInt() ?? 0;
        }
        if (portfolioData != null) {
          _portfolioValue = (portfolioData['totalValue'] as num?)?.toInt() ?? 0;
        }
        if (codexData != null) {
          final stats = codexData['stats'];
          if (stats is Map<String, dynamic>) {
            _huntsWon = (stats['huntsWon'] as num?)?.toInt() ?? 0;
            _auctionsWon = (stats['auctionsWon'] as num?)?.toInt() ?? 0;
            _extractorsLevelSum =
                (stats['extractorsLevelSum'] as num?)?.toInt() ?? 0;
            _tradeVolume = (stats['tradeVolume'] as num?)?.toInt() ?? 0;
            _codexRank = (stats['rank'] as num?)?.toInt() ?? 0;
          }
        }
        if (ledgerData != null && ledgerData['entries'] is List) {
          _ledger = (ledgerData['entries'] as List)
              .whereType<Map>()
              .map((e) => Map<String, dynamic>.from(e))
              .toList();
        }
        if (notifData != null) {
          _unreadNotifications =
              (notifData['unreadCount'] as num?)?.toInt() ?? 0;
        }
        _loading = false;
      });
    } catch (_) {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _claimDailyCourier() async {
    if (_claimingCourier) return;
    setState(() => _claimingCourier = true);
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/courier/daily',
        data: const <String, dynamic>{},
      );
      final data = res.data ?? const {};
      final rewardGlaci = (data['rewardGlaci'] as num?)?.toInt() ?? 0;
      final rewardShards = (data['rewardShards'] as num?)?.toInt() ?? 0;
      final streakDays = (data['streakDays'] as num?)?.toInt() ?? 1;
      final purseGlaci = (data['purseGlaci'] as num?)?.toInt();

      if (purseGlaci != null) {
        ref.read(authProvider.notifier).updateAfterCourier(
              purseGlaci: purseGlaci,
              rewardShards: rewardShards,
              streakDays: streakDays,
            );
      } else {
        await ref.read(authProvider.notifier).refreshMe();
      }

      if (mounted) {
        showIceToast(
          context,
          'Curierul Nordului: +${formatGlaci(rewardGlaci)} Glaci, +$rewardShards Shards (Serie $streakDays zile)!',
        );
      }
      await _loadHudData();
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) {
        setState(() => _claimingCourier = false);
      }
    }
  }

  Future<void> _generateLinkCode() async {
    if (_generatingLink) return;
    setState(() => _generatingLink = true);
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/bridge/link-code',
        data: const <String, dynamic>{},
      );
      final code = res.data?['code']?.toString() ?? '';
      if (!mounted) return;
      await showCupertinoDialog<void>(
        context: context,
        builder: (ctx) => CupertinoAlertDialog(
          title: const Text('Cod Conectare Minecraft'),
          content: Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Column(
              children: [
                const Text(
                  'Scrie în chat pe serverul Minecraft:\n/link <cod> (valabil 10 minute)',
                  style: TextStyle(fontSize: 13),
                ),
                const SizedBox(height: 12),
                Text(
                  code,
                  style: monoStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                    color: IceColors.goldLight,
                  ),
                ),
              ],
            ),
          ),
          actions: [
            CupertinoDialogAction(
              onPressed: () {
                Clipboard.setData(ClipboardData(text: code));
                Navigator.of(ctx).pop();
                showIceToast(context, 'Codul $code a fost copiat.');
              },
              child: const Text('Copiază'),
            ),
            CupertinoDialogAction(
              isDefaultAction: true,
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Închide'),
            ),
          ],
        ),
      );
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) {
        setState(() => _generatingLink = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    if (user == null) {
      return const Center(
        child: CupertinoActivityIndicator(color: IceColors.gold),
      );
    }

    final networth = user.glaci + _bankBalance + _portfolioValue;
    final legendPower = user.computeLegendPower(
      huntsWon: _huntsWon,
      extractorsLevelSum: _extractorsLevelSum,
      bankTier: _bankTier,
      auctionsWon: _auctionsWon,
    );
    final elements = ElementSkill.buildMastery(
      user: user,
      huntsWon: _huntsWon,
      extractorsLevelSum: _extractorsLevelSum,
      bankTier: _bankTier,
      auctionsWon: _auctionsWon,
      tradeVolume: _tradeVolume,
    );
    final bottomPad = MediaQuery.of(context).padding.bottom + 88;

    return IceBackground(
      child: SafeArea(
        bottom: false,
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          slivers: [
            CupertinoSliverRefreshControl(onRefresh: _loadHudData),
            SliverPadding(
              padding: EdgeInsets.fromLTRB(16, 12, 16, bottomPad),
              sliver: SliverList(
                delegate: SliverChildListDelegate([
                  _buildTopBar(user),
                  const SizedBox(height: 12),
                  _buildProfileHero(user, legendPower),
                  const SizedBox(height: 12),
                  _buildKpiGrid(user, networth, legendPower),
                  const SizedBox(height: 14),
                  _buildCourierCard(user),
                  const SizedBox(height: 18),
                  IceSectionHeader(
                    title: 'Măiestrie 5-Elemente',
                    subtitle: 'Runestone Codex • Extractoare & Vânătoare',
                    trailing: _codexRank > 0
                        ? Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: IceColors.stoneAbyss,
                              borderRadius: BorderRadius.circular(3),
                              border: Border.all(
                                color: IceColors.gold.withValues(alpha: 0.55),
                              ),
                            ),
                            child: Text(
                              'RANG #$_codexRank',
                              style: monoStyle(
                                fontSize: 10.5,
                                color: IceColors.goldLight,
                              ),
                            ),
                          )
                        : null,
                  ),
                  ...elements.map(_buildElementRow),
                  const SizedBox(height: 16),
                  const IceSectionHeader(
                    title: 'Jurnal Economic Recent',
                    subtitle: 'Registru verificat al Citadelei',
                  ),
                  if (_loading && _ledger.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(24),
                      child: Center(
                        child: CupertinoActivityIndicator(color: IceColors.gold),
                      ),
                    )
                  else if (_ledger.isEmpty)
                    IceCard(
                      child: Text(
                        'Nicio tranzacție recentă în registru.',
                        style: bodyStyle(
                          color: IceColors.textMuted,
                          fontSize: 13,
                        ),
                      ),
                    )
                  else
                    ..._ledger.map(_buildLedgerRow),
                ]),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTopBar(UserSummary user) {
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'CRONICA EROULUI',
                style: headingStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.w800,
                  color: IceColors.goldLight,
                  letterSpacing: 1.2,
                ),
              ),
              Text(
                'Citadela Boreală • Live HUD & Codex',
                style: bodyStyle(color: IceColors.textMuted, fontSize: 11.5),
              ),
            ],
          ),
        ),
        if (_unreadNotifications > 0)
          Container(
            margin: const EdgeInsets.only(right: 8),
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: IceColors.crimson.withValues(alpha: 0.18),
              borderRadius: BorderRadius.circular(4),
              border: Border.all(
                color: IceColors.crimson.withValues(alpha: 0.65),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  CupertinoIcons.bell_fill,
                  size: 11,
                  color: IceColors.crimson,
                ),
                const SizedBox(width: 4),
                Text(
                  '$_unreadNotifications',
                  style: monoStyle(fontSize: 11, color: IceColors.crimson),
                ),
              ],
            ),
          ),
        RpgGoldButton.iron(
          label: 'MC Link',
          icon: CupertinoIcons.link,
          compact: true,
          height: 34,
          loading: _generatingLink,
          onPressed: _generateLinkCode,
        ),
        const SizedBox(width: 4),
        CupertinoButton(
          padding: const EdgeInsets.all(6),
          onPressed: () async {
            await ref.read(authProvider.notifier).logout();
          },
          child: const Icon(
            CupertinoIcons.square_arrow_right,
            color: IceColors.textMuted,
            size: 19,
          ),
        ),
      ],
    );
  }

  /// RPG Character Sheet Hero Banner with gold-framed avatar & RPG XP bar.
  Widget _buildProfileHero(UserSummary user, int legendPower) {
    final rColor = roleColor(user.role);
    return IceCard(
      padding: const EdgeInsets.all(15),
      borderColor: IceColors.gold.withValues(alpha: 0.56),
      child: Column(
        children: [
          Row(
            children: [
              // Gold-framed MC avatar with online emerald gem
              Stack(
                clipBehavior: Clip.none,
                children: [
                  Container(
                    padding: const EdgeInsets.all(2.5),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(8),
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          IceColors.goldLight,
                          IceColors.gold,
                          IceColors.goldDark,
                        ],
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.45),
                          blurRadius: 8,
                          offset: const Offset(0, 3),
                        ),
                      ],
                    ),
                    child: Container(
                      padding: const EdgeInsets.all(1.5),
                      decoration: BoxDecoration(
                        color: IceColors.stoneAbyss,
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(4),
                        child: CachedNetworkImage(
                          imageUrl: user.crafatarAvatarUrl,
                          width: 58,
                          height: 58,
                          fit: BoxFit.cover,
                          placeholder: (_, __) => Container(
                            width: 58,
                            height: 58,
                            color: IceColors.surfaceAlt,
                            child: const CupertinoActivityIndicator(
                              color: IceColors.gold,
                            ),
                          ),
                          errorWidget: (_, __, ___) => Container(
                            width: 58,
                            height: 58,
                            color: IceColors.surfaceAlt,
                            child: const Icon(
                              Icons.shield_rounded,
                              color: IceColors.gold,
                              size: 30,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    right: -2,
                    bottom: -2,
                    child: Transform.rotate(
                      angle: math.pi / 4,
                      child: Container(
                        width: 11,
                        height: 11,
                        decoration: BoxDecoration(
                          color: user.online
                              ? IceColors.mint
                              : IceColors.textMuted,
                          border: Border.all(
                            color: IceColors.stoneAbyss,
                            width: 1.8,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        if (user.clanTag != null &&
                            user.clanTag!.isNotEmpty) ...[
                          Text(
                            '[${user.clanTag}] ',
                            style: monoStyle(
                              fontSize: 12,
                              color: IceColors.goldLight,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                        Expanded(
                          child: Text(
                            user.displayName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: headingStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                              color: IceColors.textPrimary,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: rColor.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(3),
                            border: Border.all(
                              color: rColor.withValues(alpha: 0.6),
                              width: 0.85,
                            ),
                          ),
                          child: Text(
                            roleLabel(user.role),
                            style: headingStyle(
                              color: rColor,
                              fontSize: 8.5,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.8,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            user.title.isNotEmpty
                                ? user.title
                                : '@${user.username}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: bodyStyle(
                              color: IceColors.textMuted,
                              fontSize: 11.5,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              // Carved level medallion
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 6,
                ),
                decoration: BoxDecoration(
                  color: IceColors.stoneAbyss,
                  borderRadius: BorderRadius.circular(5),
                  border: Border.all(
                    color: IceColors.gold.withValues(alpha: 0.58),
                    width: 1,
                  ),
                ),
                child: Column(
                  children: [
                    Text(
                      'LVL',
                      style: headingStyle(
                        color: IceColors.gold,
                        fontSize: 8.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.0,
                      ),
                    ),
                    Text(
                      '${user.level}',
                      style: monoStyle(
                        fontSize: 20,
                        color: IceColors.goldLight,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const RpgDivider(verticalPadding: 11),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'XP ${formatGlaci(user.xp)} / ${formatGlaci(user.xpNext)}',
                style: monoStyle(fontSize: 11, color: IceColors.textSecondary),
              ),
              Text(
                'REP ${user.reputation} • LP ${formatGlaci(legendPower)}',
                style: monoStyle(fontSize: 11, color: IceColors.frost),
              ),
            ],
          ),
          const SizedBox(height: 6),
          RpgProgressBar(
            value: user.xpProgress,
            color: IceColors.gold,
            endColor: IceColors.frost,
            height: 9,
          ),
        ],
      ),
    );
  }

  Widget _buildKpiGrid(UserSummary user, int networth, int legendPower) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: IceStatTile(
                label: 'Legend Power',
                value: formatGlaci(legendPower),
                icon: Icons.bolt_rounded,
                accent: IceColors.mythic,
                footnote: 'Hunts: $_huntsWon • Rep: ${user.reputation}',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: IceStatTile(
                label: 'Networth Total',
                value: '${formatCompactGlaci(networth)} G',
                icon: Icons.diamond_rounded,
                accent: IceColors.gold,
                footnote: 'Bursă: ${formatCompactGlaci(_portfolioValue)} G',
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: IceStatTile(
                label: 'Glaci (Portofel)',
                value: formatCompactGlaci(user.glaci),
                icon: CupertinoIcons.money_dollar_circle_fill,
                accent: IceColors.mint,
                footnote: '${formatGlaci(user.shards)} Shards',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: IceStatTile(
                label: 'Banca • Seif',
                value: formatCompactGlaci(_bankBalance),
                icon: Icons.account_balance_rounded,
                accent: IceColors.frost,
                footnote: '$_bankTierName • $_vaultReadyCount în Seif',
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildCourierCard(UserSummary user) {
    return IceCard(
      borderColor: IceColors.gold.withValues(alpha: 0.62),
      elevated: true,
      child: Row(
        children: [
          Transform.rotate(
            angle: math.pi / 4,
            child: Container(
              width: 36,
              height: 36,
              margin: const EdgeInsets.symmetric(horizontal: 6),
              decoration: BoxDecoration(
                color: IceColors.stoneAbyss,
                border: Border.all(
                  color: IceColors.gold.withValues(alpha: 0.72),
                  width: 1.1,
                ),
              ),
              child: Transform.rotate(
                angle: -math.pi / 4,
                child: const Icon(
                  CupertinoIcons.gift_fill,
                  color: IceColors.goldLight,
                  size: 18,
                ),
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'CURIERUL NORDULUI',
                  style: headingStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: IceColors.goldLight,
                    letterSpacing: 0.8,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Serie: ${user.streakDays} zile • Recompensă zilnică Glaci & Shards',
                  style: bodyStyle(
                    color: IceColors.textMuted,
                    fontSize: 11.5,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          RpgGoldButton(
            label: 'Revendică',
            compact: true,
            height: 36,
            loading: _claimingCourier,
            onPressed: _claimDailyCourier,
          ),
        ],
      ),
    );
  }

  /// Runestone mastery card with diamond rune emblem socket & forged progress bar.
  Widget _buildElementRow(ElementSkill skill) {
    return IceCard(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 11),
      borderColor: skill.color.withValues(alpha: 0.36),
      child: Column(
        children: [
          Row(
            children: [
              Transform.rotate(
                angle: math.pi / 4,
                child: Container(
                  width: 28,
                  height: 28,
                  margin: const EdgeInsets.symmetric(horizontal: 4),
                  decoration: BoxDecoration(
                    color: IceColors.stoneAbyss,
                    border: Border.all(
                      color: skill.color.withValues(alpha: 0.65),
                      width: 1.0,
                    ),
                  ),
                  child: Transform.rotate(
                    angle: -math.pi / 4,
                    child: Icon(skill.icon, color: skill.color, size: 15),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      skill.name.toUpperCase(),
                      style: headingStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: skill.color,
                        letterSpacing: 0.9,
                      ),
                    ),
                    Text(
                      skill.subtitle,
                      style: bodyStyle(
                        color: IceColors.textMuted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2.5),
                decoration: BoxDecoration(
                  color: IceColors.stoneAbyss,
                  borderRadius: BorderRadius.circular(3),
                  border: Border.all(
                    color: skill.color.withValues(alpha: 0.35),
                    width: 0.8,
                  ),
                ),
                child: Text(
                  'LVL ${skill.level}/${skill.maxLevel}',
                  style: monoStyle(
                    fontSize: 11,
                    color: IceColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 9),
          RpgProgressBar(
            value: skill.progress,
            color: skill.color,
            height: 6,
          ),
        ],
      ),
    );
  }

  Widget _buildLedgerRow(Map<String, dynamic> entry) {
    final deltaGlaci = (entry['deltaGlaci'] as num?)?.toInt() ?? 0;
    final deltaShards = (entry['deltaShards'] as num?)?.toInt() ?? 0;
    final note = entry['note']?.toString() ?? entry['kind']?.toString() ?? '';
    final createdAt = DateTime.tryParse(entry['createdAt']?.toString() ?? '');
    final positive = deltaGlaci >= 0;
    final accent = positive ? IceColors.mint : IceColors.crimson;

    return IceCard(
      margin: const EdgeInsets.only(bottom: 7),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      showRivets: false,
      borderColor: accent.withValues(alpha: 0.30),
      child: Row(
        children: [
          Transform.rotate(
            angle: math.pi / 4,
            child: Container(
              width: 8,
              height: 8,
              margin: const EdgeInsets.only(left: 2, right: 12),
              decoration: BoxDecoration(
                color: accent,
                border: Border.all(color: IceColors.goldDark, width: 0.6),
              ),
            ),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  note,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: bodyStyle(
                    color: IceColors.textPrimary,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                if (createdAt != null)
                  Text(
                    timeago.format(createdAt, locale: 'ro'),
                    style: bodyStyle(
                      color: IceColors.textMuted,
                      fontSize: 10.5,
                    ),
                  ),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (deltaGlaci != 0)
                Text(
                  '${positive ? '+' : ''}${formatGlaci(deltaGlaci)} G',
                  style: monoStyle(
                    fontSize: 12,
                    color: accent,
                  ),
                ),
              if (deltaShards != 0)
                Text(
                  '${deltaShards > 0 ? '+' : ''}$deltaShards S',
                  style: monoStyle(fontSize: 11, color: IceColors.goldLight),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
