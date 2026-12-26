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
                    color: IceColors.iceCyan,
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
      return const Center(child: CupertinoActivityIndicator());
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
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 100),
              sliver: SliverList(
                delegate: SliverChildListDelegate([
                  _buildTopBar(user),
                  const SizedBox(height: 14),
                  _buildProfileHero(user, legendPower),
                  const SizedBox(height: 14),
                  _buildKpiGrid(user, networth, legendPower),
                  const SizedBox(height: 16),
                  _buildCourierCard(user),
                  const SizedBox(height: 18),
                  IceSectionHeader(
                    title: 'Măiestrie 5-Elemente',
                    subtitle: 'Progres RPG din Codex, Extractoare & Vânătoare',
                    trailing: _codexRank > 0
                        ? Text(
                            'Rang #$_codexRank',
                            style: monoStyle(
                              fontSize: 12,
                              color: IceColors.gold,
                            ),
                          )
                        : null,
                  ),
                  ...elements.map(_buildElementRow),
                  const SizedBox(height: 18),
                  const IceSectionHeader(
                    title: 'Jurnal Economic Recent',
                    subtitle: 'Tranzacții verificate server-side',
                  ),
                  if (_loading && _ledger.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(24),
                      child: Center(child: CupertinoActivityIndicator()),
                    )
                  else if (_ledger.isEmpty)
                    const IceCard(
                      child: Text(
                        'Nicio tranzacție recentă în jurnal.',
                        style: TextStyle(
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
              Text('LIVE HUD & CODEX', style: headingStyle(fontSize: 19)),
              const Text(
                'IceLegends SMP RPG v4',
                style: TextStyle(color: IceColors.textMuted, fontSize: 12),
              ),
            ],
          ),
        ),
        if (_unreadNotifications > 0)
          Container(
            margin: const EdgeInsets.only(right: 8),
            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
            decoration: BoxDecoration(
              color: IceColors.crimson.withValues(alpha: 0.18),
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: IceColors.crimson.withValues(alpha: 0.5),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  CupertinoIcons.bell_fill,
                  size: 12,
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
        CupertinoButton(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          color: IceColors.bgElevated,
          borderRadius: BorderRadius.circular(10),
          onPressed: _generatingLink ? null : _generateLinkCode,
          child: _generatingLink
              ? const CupertinoActivityIndicator(radius: 8)
              : const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(CupertinoIcons.link,
                        size: 14, color: IceColors.iceCyan),
                    SizedBox(width: 4),
                    Text(
                      'MC Link',
                      style: TextStyle(
                        color: IceColors.iceCyan,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
        ),
        const SizedBox(width: 6),
        CupertinoButton(
          padding: const EdgeInsets.all(8),
          onPressed: () async {
            await ref.read(authProvider.notifier).logout();
          },
          child: const Icon(
            CupertinoIcons.square_arrow_right,
            color: IceColors.textMuted,
            size: 20,
          ),
        ),
      ],
    );
  }

  Widget _buildProfileHero(UserSummary user, int legendPower) {
    final rColor = roleColor(user.role);
    return IceCard(
      borderColor: IceColors.iceCyan.withValues(alpha: 0.35),
      child: Column(
        children: [
          Row(
            children: [
              Stack(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: CachedNetworkImage(
                      imageUrl: user.crafatarAvatarUrl,
                      width: 60,
                      height: 60,
                      fit: BoxFit.cover,
                      placeholder: (_, __) => Container(
                        width: 60,
                        height: 60,
                        color: IceColors.bgElevated,
                        child: const CupertinoActivityIndicator(),
                      ),
                      errorWidget: (_, __, ___) => Container(
                        width: 60,
                        height: 60,
                        color: IceColors.bgElevated,
                        child: const Icon(
                          Icons.person_rounded,
                          color: IceColors.iceCyan,
                          size: 32,
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    right: 2,
                    bottom: 2,
                    child: Container(
                      width: 12,
                      height: 12,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: user.online
                            ? IceColors.mint
                            : IceColors.textMuted,
                        border: Border.all(
                          color: IceColors.bgSurface,
                          width: 2,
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
                              fontSize: 13,
                              color: IceColors.gold,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                        Expanded(
                          child: Text(
                            user.displayName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: headingStyle(fontSize: 18),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: rColor.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(
                              color: rColor.withValues(alpha: 0.5),
                            ),
                          ),
                          child: Text(
                            roleLabel(user.role),
                            style: TextStyle(
                              color: rColor,
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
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
                            style: const TextStyle(
                              color: IceColors.textMuted,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  const Text(
                    'LVL',
                    style: TextStyle(
                      color: IceColors.textMuted,
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    '${user.level}',
                    style: monoStyle(
                      fontSize: 22,
                      color: IceColors.iceCyan,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'XP ${formatGlaci(user.xp)} / ${formatGlaci(user.xpNext)}',
                style: monoStyle(fontSize: 11, color: IceColors.textSecondary),
              ),
              Text(
                'Reputație: ${user.reputation} • LP ${formatGlaci(legendPower)}',
                style: monoStyle(fontSize: 11, color: IceColors.frost),
              ),
            ],
          ),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: user.xpProgress,
              minHeight: 7,
              backgroundColor: IceColors.bgDeep,
              valueColor: const AlwaysStoppedAnimation<Color>(
                IceColors.iceCyan,
              ),
            ),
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
                accent: IceColors.iceCyan,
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
      borderColor: IceColors.gold.withValues(alpha: 0.38),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: IceColors.gold.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              CupertinoIcons.gift_fill,
              color: IceColors.gold,
              size: 22,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Curierul Nordului',
                  style: headingStyle(fontSize: 15, color: IceColors.gold),
                ),
                const SizedBox(height: 2),
                Text(
                  'Serie activă: ${user.streakDays} zile • Recompensă zilnică Glaci & Shards',
                  style: const TextStyle(
                    color: IceColors.textMuted,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          CupertinoButton(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            color: IceColors.gold,
            borderRadius: BorderRadius.circular(10),
            onPressed: _claimingCourier ? null : _claimDailyCourier,
            child: _claimingCourier
                ? const CupertinoActivityIndicator(
                    radius: 8,
                    color: IceColors.bgDeep,
                  )
                : const Text(
                    'Revendică',
                    style: TextStyle(
                      color: IceColors.bgDeep,
                      fontWeight: FontWeight.w700,
                      fontSize: 12,
                    ),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildElementRow(ElementSkill skill) {
    return IceCard(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
      child: Column(
        children: [
          Row(
            children: [
              Icon(skill.icon, color: skill.color, size: 18),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      skill.name,
                      style: headingStyle(fontSize: 14, color: skill.color),
                    ),
                    Text(
                      skill.subtitle,
                      style: const TextStyle(
                        color: IceColors.textMuted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
              Text(
                'Lvl ${skill.level}/${skill.maxLevel}',
                style: monoStyle(fontSize: 12, color: IceColors.textPrimary),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: skill.progress,
              minHeight: 5,
              backgroundColor: IceColors.bgDeep,
              valueColor: AlwaysStoppedAnimation<Color>(skill.color),
            ),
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

    return IceCard(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          Icon(
            positive
                ? CupertinoIcons.arrow_down_left_circle_fill
                : CupertinoIcons.arrow_up_right_circle_fill,
            color: positive ? IceColors.mint : IceColors.crimson,
            size: 18,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  note,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: IceColors.textPrimary,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                if (createdAt != null)
                  Text(
                    timeago.format(createdAt, locale: 'ro'),
                    style: const TextStyle(
                      color: IceColors.textMuted,
                      fontSize: 11,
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
                    color: positive ? IceColors.mint : IceColors.crimson,
                  ),
                ),
              if (deltaShards != 0)
                Text(
                  '${deltaShards > 0 ? '+' : ''}$deltaShards S',
                  style: monoStyle(fontSize: 11, color: IceColors.gold),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
