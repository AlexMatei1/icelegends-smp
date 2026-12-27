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
      await showMcDialog<void>(
        context: context,
        title: 'Cod Conectare Minecraft',
        accent: IceColors.iceCyan,
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Scrie în chat pe serverul Minecraft:\n/link <cod> (valabil 10 minute)',
              textAlign: TextAlign.center,
              style: bodyStyle(color: IceColors.textSecondary, fontSize: 12.5),
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
              decoration: mcFieldDecoration(accent: IceColors.gold),
              child: Text(
                code,
                style: monoStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                  color: IceColors.goldLight,
                  letterSpacing: 2.0,
                ),
              ),
            ),
          ],
        ),
        actions: [
          RpgGoldButton.iron(
            label: 'Închide',
            compact: true,
            onPressed: () => Navigator.of(context).pop(),
          ),
          RpgGoldButton.emerald(
            label: 'Copiază',
            compact: true,
            onPressed: () {
              Clipboard.setData(ClipboardData(text: code));
              Navigator.of(context).pop();
              showIceToast(context, 'Codul $code a fost copiat.');
            },
          ),
        ],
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
    final bottomPad = MediaQuery.of(context).padding.bottom + 108;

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
              padding: EdgeInsets.fromLTRB(14, 10, 14, bottomPad),
              sliver: SliverList(
                delegate: SliverChildListDelegate([
                  _buildTopBar(user),
                  const SizedBox(height: 12),
                  _buildProfileHero(user, legendPower),
                  const SizedBox(height: 12),
                  _buildKpiGrid(user, networth, legendPower),
                  const SizedBox(height: 12),
                  _buildCourierCard(user),
                  const SizedBox(height: 16),
                  IceSectionHeader(
                    title: 'Măiestrie 5-Elemente',
                    subtitle: 'Sloturi Codex • Extractoare & Vânătoare',
                    trailing: _codexRank > 0
                        ? Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 3,
                            ),
                            decoration: mcFieldDecoration(accent: IceColors.gold),
                            child: Text(
                              'RANG #$_codexRank',
                              style: monoStyle(
                                fontSize: 10,
                                color: IceColors.goldLight,
                              ),
                            ),
                          )
                        : null,
                  ),
                  _buildElementSlotRow(elements),
                  const SizedBox(height: 10),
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
                'CODEX EROU',
                style: headingStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: IceColors.goldLight,
                  letterSpacing: 0.7,
                ),
              ),
              Text(
                'Citadela Boreală • Live HUD & Inventar',
                style: bodyStyle(color: IceColors.textMuted, fontSize: 11.5),
              ),
            ],
          ),
        ),
        if (_unreadNotifications > 0)
          Container(
            margin: const EdgeInsets.only(right: 6),
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
            decoration: BoxDecoration(
              color: IceColors.crimson.withValues(alpha: 0.18),
              border: Border.all(color: IceColors.crimson, width: 1.5),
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
                  style: monoStyle(fontSize: 10.5, color: IceColors.crimson),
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
        McSlot(
          size: 34,
          padding: EdgeInsets.zero,
          onTap: () async {
            await ref.read(authProvider.notifier).logout();
          },
          child: const Icon(
            CupertinoIcons.square_arrow_right,
            color: IceColors.crimson,
            size: 16,
          ),
        ),
      ],
    );
  }

  /// Authentic Minecraft Character Sheet Hero Window.
  Widget _buildProfileHero(UserSummary user, int legendPower) {
    final rColor = roleColor(user.role);
    return IceCard(
      padding: const EdgeInsets.all(14),
      borderColor: IceColors.gold.withValues(alpha: 0.78),
      elevated: true,
      child: Column(
        children: [
          Row(
            children: [
              // Pixel-framed Minecraft Crafatar avatar inside McSlot
              Stack(
                clipBehavior: Clip.none,
                children: [
                  McSlot(
                    size: 64,
                    padding: const EdgeInsets.all(2),
                    accentColor: IceColors.gold,
                    showRarityBar: true,
                    child: CachedNetworkImage(
                      imageUrl: user.crafatarAvatarUrl,
                      width: 56,
                      height: 56,
                      fit: BoxFit.cover,
                      filterQuality: FilterQuality.none,
                      placeholder: (_, __) => Container(
                        color: IceColors.surfaceAlt,
                        child: const CupertinoActivityIndicator(
                          color: IceColors.gold,
                        ),
                      ),
                      errorWidget: (_, __, ___) => Container(
                        color: IceColors.surfaceAlt,
                        child: const Icon(
                          Icons.shield_rounded,
                          color: IceColors.gold,
                          size: 28,
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    right: -2,
                    bottom: -2,
                    child: Container(
                      width: 11,
                      height: 11,
                      decoration: BoxDecoration(
                        color: user.online
                            ? IceColors.xpGreen
                            : IceColors.textMuted,
                        border: Border.all(
                          color: IceColors.bevelDark,
                          width: 2,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(width: 12),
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
                              fontSize: 11.5,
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
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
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
                            horizontal: 6,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: IceColors.slotBg,
                            border: Border.all(color: rColor, width: 1.4),
                          ),
                          child: Text(
                            roleLabel(user.role),
                            style: pixelStyle(
                              color: rColor,
                              fontSize: 7.2,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.4,
                            ),
                          ),
                        ),
                        const SizedBox(width: 7),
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
              // Carved pixel level medallion
              McSlot(
                width: 52,
                height: 52,
                accentColor: IceColors.xpGreen,
                padding: const EdgeInsets.all(2),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      'LVL',
                      style: pixelStyle(
                        color: IceColors.xpGreen,
                        fontSize: 7,
                      ),
                    ),
                    Text(
                      '${user.level}',
                      style: monoStyle(
                        fontSize: 18,
                        color: IceColors.goldLight,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const RpgDivider(verticalPadding: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'XP ${formatGlaci(user.xp)} / ${formatGlaci(user.xpNext)}',
                style: monoStyle(fontSize: 10.5, color: IceColors.textSecondary),
              ),
              Text(
                'REP ${user.reputation} • LP ${formatGlaci(legendPower)}',
                style: monoStyle(fontSize: 10.5, color: IceColors.iceCyan),
              ),
            ],
          ),
          const SizedBox(height: 4),
          McXpBar(
            level: user.level,
            progress: user.xpProgress,
            height: 9,
            showLevelBadge: false,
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
            const SizedBox(width: 8),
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
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: IceStatTile(
                label: 'Glaci (Portofel)',
                value: formatCompactGlaci(user.glaci),
                icon: CupertinoIcons.money_dollar_circle_fill,
                accent: IceColors.xpGreen,
                footnote: '${formatGlaci(user.shards)} Shards',
              ),
            ),
            const SizedBox(width: 8),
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
      borderColor: IceColors.gold,
      elevated: true,
      padding: const EdgeInsets.all(11),
      child: Row(
        children: [
          McSlot(
            size: 46,
            accentColor: IceColors.gold,
            showRarityBar: true,
            stackCount: '${user.streakDays}z',
            stackColor: IceColors.goldLight,
            padding: EdgeInsets.zero,
            child: const Icon(
              CupertinoIcons.gift_fill,
              color: IceColors.goldLight,
              size: 20,
            ),
          ),
          const SizedBox(width: 11),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'CURIERUL NORDULUI',
                  style: headingStyle(
                    fontSize: 11,
                    color: IceColors.goldLight,
                    letterSpacing: 0.4,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Serie: ${user.streakDays} zile • Recompensă zilnică Glaci & Shards',
                  style: bodyStyle(
                    color: IceColors.textMuted,
                    fontSize: 11,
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

  /// Authentic 5-slot Minecraft Elemental Mastery Quickbar strip.
  Widget _buildElementSlotRow(List<ElementSkill> elements) {
    return Row(
      children: [
        for (int i = 0; i < elements.length; i++) ...[
          if (i > 0) const SizedBox(width: 6),
          Expanded(
            child: McSlot(
              height: 54,
              slotNumber: '${i + 1}',
              stackCount: '${elements[i].level}',
              stackColor: elements[i].color,
              accentColor: elements[i].color,
              showRarityBar: true,
              padding: const EdgeInsets.all(4),
              child: Icon(
                elements[i].icon,
                size: 20,
                color: elements[i].color,
              ),
            ),
          ),
        ],
      ],
    );
  }

  /// Recessed Minecraft Mastery row.
  Widget _buildElementRow(ElementSkill skill) {
    return IceCard(
      margin: const EdgeInsets.only(bottom: 7),
      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
      borderColor: skill.color.withValues(alpha: 0.55),
      showRivets: false,
      child: Column(
        children: [
          Row(
            children: [
              McSlot(
                size: 32,
                accentColor: skill.color,
                padding: EdgeInsets.zero,
                child: Icon(skill.icon, color: skill.color, size: 15),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      skill.name.toUpperCase(),
                      style: pixelStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w700,
                        color: skill.color,
                        letterSpacing: 0.5,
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
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                decoration: mcFieldDecoration(accent: skill.color),
                child: Text(
                  'LVL ${skill.level}/${skill.maxLevel}',
                  style: monoStyle(
                    fontSize: 10.5,
                    color: IceColors.textPrimary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          RpgProgressBar(
            value: skill.progress,
            color: skill.color,
            height: 7,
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
    final accent = positive ? IceColors.xpGreen : IceColors.crimson;

    return IceCard(
      margin: const EdgeInsets.only(bottom: 7),
      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
      showRivets: false,
      borderColor: accent.withValues(alpha: 0.45),
      child: Row(
        children: [
          Container(
            width: 8,
            height: 8,
            margin: const EdgeInsets.only(right: 10),
            decoration: BoxDecoration(
              color: accent,
              border: Border.all(color: IceColors.bevelDark, width: 1.2),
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
                    fontSize: 11.5,
                    color: accent,
                  ),
                ),
              if (deltaShards != 0)
                Text(
                  '${deltaShards > 0 ? '+' : ''}$deltaShards S',
                  style: monoStyle(fontSize: 10.5, color: IceColors.goldLight),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
