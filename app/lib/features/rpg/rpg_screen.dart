import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class RpgScreen extends ConsumerStatefulWidget {
  final int? requestedSegment;
  final int segmentRequestSeq;

  const RpgScreen({
    super.key,
    this.requestedSegment,
    this.segmentRequestSeq = 0,
  });

  @override
  ConsumerState<RpgScreen> createState() => _RpgScreenState();
}

class _RpgScreenState extends ConsumerState<RpgScreen> {
  int _segment = 0; // 0 Extractoare, 1 Vânătoare, 2 Archon, 3 Calendar
  bool _loading = true;
  String? _busyKey;

  List<Map<String, dynamic>> _extractors = [];
  List<Map<String, dynamic>> _hunts = [];
  Map<String, dynamic>? _archonData;
  List<Map<String, dynamic>> _events = [];

  @override
  void initState() {
    super.initState();
    if (widget.requestedSegment != null) {
      _segment = widget.requestedSegment!.clamp(0, 3);
    }
    _loadCurrentTab();
  }

  @override
  void didUpdateWidget(covariant RpgScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.segmentRequestSeq != oldWidget.segmentRequestSeq &&
        widget.requestedSegment != null) {
      final target = widget.requestedSegment!.clamp(0, 3);
      if (target != _segment) {
        setState(() => _segment = target);
      }
      _loadCurrentTab();
    }
  }

  Future<void> _loadCurrentTab() async {
    setState(() => _loading = true);
    try {
      final dio = ApiClient.instance.dio;
      if (_segment == 0) {
        final res = await dio.get<Map<String, dynamic>>('/api/extractors');
        final list = (res.data?['extractors'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _extractors = list);
      } else if (_segment == 1) {
        final res = await dio.get<Map<String, dynamic>>('/api/hunts');
        final list = (res.data?['hunts'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _hunts = list);
      } else if (_segment == 2) {
        final res = await dio.get<Map<String, dynamic>>('/api/archon');
        if (mounted) setState(() => _archonData = res.data);
      } else {
        final res = await dio.get<Map<String, dynamic>>('/api/events');
        final list = (res.data?['events'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _events = list);
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _extractorAction(
    Map<String, dynamic> ext,
    String action, {
    bool sellAfterCollect = false,
  }) async {
    final id = ext['id']?.toString() ?? '';
    final key = '$id:$action:${sellAfterCollect ? 'sell' : 'keep'}';
    if (_busyKey != null) return;
    setState(() => _busyKey = key);

    try {
      final dio = ApiClient.instance.dio;
      final res = await dio.post<Map<String, dynamic>>(
        '/api/extractors/$id/$action',
        data: const <String, dynamic>{},
      );
      final data = res.data ?? const {};
      final purse = (data['purseGlaci'] as num?)?.toInt();
      if (purse != null) {
        ref.read(authProvider.notifier).updatePurseGlaci(purse);
      }

      if (action == 'collect' && sellAfterCollect) {
        final collectedQty = (data['collectedQty'] as num?)?.toInt() ?? 0;
        final itemId = ext['itemId']?.toString() ?? '';
        if (collectedQty > 0 && itemId.isNotEmpty) {
          final sellRes = await dio.post<Map<String, dynamic>>(
            '/api/exchange/instant-sell',
            data: {'itemId': itemId, 'quantity': collectedQty},
          );
          final earned = (sellRes.data?['earnedGlaci'] as num?)?.toInt() ?? 0;
          final newPurse = (sellRes.data?['purseGlaci'] as num?)?.toInt();
          if (newPurse != null) {
            ref.read(authProvider.notifier).updatePurseGlaci(newPurse);
          }
          if (mounted) {
            showIceToast(
              context,
              'Colectat și vândut ${collectedQty}x pentru +${formatGlaci(earned)} Glaci!',
            );
          }
        }
      } else if (mounted) {
        if (action == 'collect') {
          final qty = (data['collectedQty'] as num?)?.toInt() ?? 0;
          showIceToast(context, 'Ai colectat ${qty}x ${ext['itemName']} în Seif!');
        } else if (action == 'refuel') {
          showIceToast(context, 'Extractorul a fost realimentat!');
        } else {
          showIceToast(context, 'Extractor îmbunătățit cu succes!');
        }
      }

      await _loadCurrentTab();
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _busyKey = null);
    }
  }

  Future<void> _startHunt(Map<String, dynamic> hunt) async {
    final code = hunt['code']?.toString() ?? '';
    if (_busyKey != null || code.isEmpty) return;
    setState(() => _busyKey = 'hunt:$code');
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/hunts/start',
        data: {'huntCode': code},
      );
      final purse = (res.data?['purseGlaci'] as num?)?.toInt();
      if (purse != null) {
        ref.read(authProvider.notifier).updatePurseGlaci(purse);
      }
      if (mounted) {
        showIceToast(context, 'Contractul ${hunt['name']} a început!');
        await _loadCurrentTab();
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _busyKey = null);
    }
  }

  Future<void> _voteArchon(String candidateId) async {
    if (_busyKey != null) return;
    setState(() => _busyKey = 'vote:$candidateId');
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/archon/vote',
        data: {'candidateId': candidateId},
      );
      if (mounted) {
        final updatedCandidates = res.data?['candidates'];
        if (_archonData != null && updatedCandidates is List) {
          setState(() {
            _archonData = {
              ..._archonData!,
              'candidates': updatedCandidates,
            };
          });
        }
        showIceToast(
          context,
          'Votul tău în Consiliul de Gheață a fost înregistrat!',
        );
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _busyKey = null);
    }
  }

  Future<void> _toggleRsvp(String eventId) async {
    if (_busyKey != null) return;
    setState(() => _busyKey = 'rsvp:$eventId');
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/events/$eventId/rsvp',
        data: const <String, dynamic>{},
      );
      final updated = res.data?['event'];
      if (mounted && updated is Map) {
        setState(() {
          for (int i = 0; i < _events.length; i++) {
            if (_events[i]['id']?.toString() == eventId) {
              _events[i] = Map<String, dynamic>.from(updated);
              break;
            }
          }
        });
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _busyKey = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomPad = MediaQuery.of(context).padding.bottom + 108;

    return IceBackground(
      child: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'FORJA & PROGRES RPG',
                    style: headingStyle(
                      fontSize: 15.5,
                      color: IceColors.goldLight,
                      letterSpacing: 0.6,
                    ),
                  ),
                  Text(
                    'Extractoare, Contracte, Consiliu & Evenimente',
                    style: bodyStyle(color: IceColors.textMuted, fontSize: 11.5),
                  ),
                  const RpgDivider(verticalPadding: 8),
                  RpgSegmentedBar(
                    labels: const [
                      'Extractoare',
                      'Vânătoare',
                      'Archon',
                      'Calendar',
                    ],
                    selectedIndex: _segment,
                    activeAccent: const Color(0xFFF97316),
                    onChanged: (val) {
                      if (val == _segment) return;
                      setState(() => _segment = val);
                      _loadCurrentTab();
                    },
                  ),
                ],
              ),
            ),
            Expanded(
              child: CustomScrollView(
                physics: const BouncingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                slivers: [
                  CupertinoSliverRefreshControl(onRefresh: _loadCurrentTab),
                  SliverPadding(
                    padding: EdgeInsets.fromLTRB(14, 4, 14, bottomPad),
                    sliver: _buildSliver(),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSliver() {
    if (_loading) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: Center(
          child: CupertinoActivityIndicator(color: IceColors.gold),
        ),
      );
    }
    switch (_segment) {
      case 0:
        return _buildExtractorsSliver();
      case 1:
        return _buildHuntsSliver();
      case 2:
        return _buildArchonSliver();
      case 3:
      default:
        return _buildEventsSliver();
    }
  }

  Widget _buildExtractorsSliver() {
    if (_extractors.isEmpty) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: Icons.precision_manufacturing_rounded,
          title: 'Fără Extractoare Active',
          message: 'Extractoarele tale elementale vor apărea aici.',
        ),
      );
    }

    return SliverList(
      delegate: SliverChildBuilderDelegate(
        (context, index) {
          final ext = _extractors[index];
          final stored = (ext['storedQty'] as num?)?.toInt() ?? 0;
          final maxStorage = (ext['maxStorage'] as num?)?.toInt() ?? 1;
          final fuelSec = (ext['fuelSecondsRemaining'] as num?)?.toInt() ?? 0;
          final maxFuel = (ext['maxFuelSeconds'] as num?)?.toInt() ?? 1;
          final fuelCost = (ext['fuelCostPerRefill'] as num?)?.toInt() ?? 0;
          final upgradeCost = (ext['upgradeCost'] as num?)?.toInt();
          final level = (ext['level'] as num?)?.toInt() ?? 1;
          final rate = (ext['ratePerHour'] as num?)?.toInt() ?? 0;

          final storageRatio =
              (stored / (maxStorage > 0 ? maxStorage : 1)).clamp(0.0, 1.0);
          final fuelRatio =
              (fuelSec / (maxFuel > 0 ? maxFuel : 1)).clamp(0.0, 1.0);
          final lowFuel = fuelSec < 1800;

          return IceCard(
            margin: const EdgeInsets.only(bottom: 10),
            borderColor: lowFuel ? IceColors.crimson : IceColors.gold,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    McSlot(
                      size: 46,
                      slotNumber: '${ext['slotIndex']}',
                      stackCount: '$stored',
                      stackColor: IceColors.xpGreen,
                      accentColor: lowFuel ? IceColors.crimson : IceColors.iceCyan,
                      showRarityBar: true,
                      padding: EdgeInsets.zero,
                      child: Icon(
                        mcItemIcon(null, ext['itemName']?.toString()),
                        color: IceColors.iceCyan,
                        size: 20,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${ext['name']}',
                            style: headingStyle(
                              fontSize: 12,
                              color: IceColors.goldLight,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${ext['itemName']} • $rate/oră',
                            style: bodyStyle(
                              color: IceColors.iceCyan,
                              fontSize: 11.5,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 4,
                      ),
                      decoration: mcFieldDecoration(accent: IceColors.iceCyan),
                      child: Text(
                        'LVL $level/10',
                        style: monoStyle(
                          fontSize: 10,
                          color: IceColors.iceCyan,
                        ),
                      ),
                    ),
                  ],
                ),
                const RpgDivider(verticalPadding: 9),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'STOCARE',
                      style: pixelStyle(
                        color: IceColors.textMuted,
                        fontSize: 7.5,
                        letterSpacing: 0.4,
                      ),
                    ),
                    Text(
                      '$stored / $maxStorage',
                      style: monoStyle(fontSize: 11, color: IceColors.xpGreen),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                RpgProgressBar(
                  value: storageRatio,
                  color: IceColors.xpGreen,
                  height: 8,
                ),
                const SizedBox(height: 9),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'COMBUSTIBIL',
                      style: pixelStyle(
                        color: IceColors.textMuted,
                        fontSize: 7.5,
                        letterSpacing: 0.4,
                      ),
                    ),
                    Text(
                      formatDurationShort(fuelSec),
                      style: monoStyle(
                        fontSize: 11,
                        color: lowFuel ? IceColors.crimson : IceColors.goldLight,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                RpgProgressBar(
                  value: fuelRatio,
                  color: lowFuel ? IceColors.crimson : IceColors.gold,
                  height: 8,
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    _miniBtn(
                      label: 'Colectează',
                      color: IceColors.xpGreen,
                      enabled: stored > 0 && _busyKey == null,
                      onTap: () => _extractorAction(ext, 'collect'),
                    ),
                    _miniBtn(
                      label: 'Vinde Instant',
                      color: IceColors.gold,
                      enabled: stored > 0 && _busyKey == null,
                      onTap: () => _extractorAction(
                        ext,
                        'collect',
                        sellAfterCollect: true,
                      ),
                    ),
                    _miniBtn(
                      label: 'Combustibil ${formatCompactGlaci(fuelCost)}',
                      color: IceColors.iceCyan,
                      enabled: _busyKey == null,
                      onTap: () => _extractorAction(ext, 'refuel'),
                    ),
                    if (upgradeCost != null)
                      _miniBtn(
                        label: 'Upgrade ${formatCompactGlaci(upgradeCost)}',
                        color: IceColors.mythic,
                        enabled: _busyKey == null,
                        onTap: () => _extractorAction(ext, 'upgrade'),
                      ),
                  ],
                ),
              ],
            ),
          );
        },
        childCount: _extractors.length,
      ),
    );
  }

  Widget _buildHuntsSliver() {
    if (_hunts.isEmpty) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: Icons.shield_rounded,
          title: 'Fără Contracte de Vânătoare',
          message: 'Contractele de îngheț vor apărea aici.',
        ),
      );
    }

    return SliverList(
      delegate: SliverChildBuilderDelegate(
        (context, index) {
          final h = _hunts[index];
          final tier = h['tier']?.toString().toUpperCase() ?? 'T1';
          final cost = (h['entryCostGlaci'] as num?)?.toInt() ?? 0;
          final minR = (h['minRewardGlaci'] as num?)?.toInt() ?? 0;
          final maxR = (h['maxRewardGlaci'] as num?)?.toInt() ?? 0;
          final xp = (h['rewardXp'] as num?)?.toInt() ?? 0;
          final duration = (h['durationSeconds'] as num?)?.toInt() ?? 0;
          final recLvl = (h['recommendedLevel'] as num?)?.toInt() ?? 1;
          final activeRun = h['activeRun'] as Map?;
          final loot = (h['lootPreview'] as List? ?? const [])
              .whereType<Map>()
              .toList();

          return IceCard(
            margin: const EdgeInsets.only(bottom: 10),
            borderColor: activeRun != null
                ? IceColors.xpGreen
                : IceColors.auroraViolet,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    McSlot(
                      size: 40,
                      accentColor: IceColors.auroraViolet,
                      padding: EdgeInsets.zero,
                      child: Text(
                        tier,
                        style: pixelStyle(
                          fontSize: 9,
                          color: IceColors.auroraViolet,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        h['name']?.toString() ?? '',
                        style: headingStyle(
                          fontSize: 12,
                          color: IceColors.goldLight,
                        ),
                      ),
                    ),
                    Text(
                      'LVL $recLvl+',
                      style: monoStyle(fontSize: 11, color: IceColors.iceCyan),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  'Recompensă: ${formatGlaci(minR)}–${formatGlaci(maxR)} G • +$xp XP • Durată: ${formatDurationShort(duration)}',
                  style: bodyStyle(
                    color: IceColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
                if (loot.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: loot.map((l) {
                      return Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          RarityBadge(
                            rarity: l['rarity']?.toString() ?? 'common',
                            compact: true,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            '${l['itemName']} (${l['dropPct']}%)',
                            style: bodyStyle(
                              color: IceColors.textMuted,
                              fontSize: 11,
                            ),
                          ),
                        ],
                      );
                    }).toList(),
                  ),
                ],
                const SizedBox(height: 12),
                if (activeRun != null)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: IceColors.xpGreen.withValues(alpha: 0.14),
                      border: Border.all(color: IceColors.xpGreen, width: 1.5),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          CupertinoIcons.timer,
                          size: 16,
                          color: IceColors.xpGreen,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Vânătoare în desfășurare (${activeRun['outcome']})',
                            style: bodyStyle(
                              color: IceColors.xpGreen,
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  SizedBox(
                    width: double.infinity,
                    child: RpgGoldButton(
                      label: 'Pornește (${formatGlaci(cost)} G)',
                      compact: true,
                      height: 40,
                      onPressed:
                          _busyKey == null ? () => _startHunt(h) : null,
                    ),
                  ),
              ],
            ),
          );
        },
        childCount: _hunts.length,
      ),
    );
  }

  Widget _buildArchonSliver() {
    final data = _archonData;
    if (data == null) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: Icons.how_to_vote_rounded,
          title: 'Consiliul de Gheață',
          message: 'Nu există date despre ciclul curent de vot.',
        ),
      );
    }

    final candidates = (data['candidates'] as List? ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    return SliverList(
      delegate: SliverChildListDelegate([
        IceCard(
          borderColor: IceColors.gold,
          elevated: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'CONSILIUL DE GHEAȚĂ • ${data['cycleId'] ?? ''}',
                style: headingStyle(
                  fontSize: 12,
                  color: IceColors.goldLight,
                ),
              ),
              const RpgDivider(verticalPadding: 7),
              Text(
                'Archon curent: ${data['currentArchon'] ?? '—'} • Total voturi: ${data['totalVotes'] ?? 0}',
                style: bodyStyle(
                  color: IceColors.textSecondary,
                  fontSize: 12,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        ...candidates.map((c) {
          final votedByMe = c['votedByMe'] == true;
          final votePct = (c['votePct'] as num?)?.toDouble() ?? 0.0;
          final votes = (c['votes'] as num?)?.toInt() ?? 0;

          return IceCard(
            margin: const EdgeInsets.only(bottom: 9),
            borderColor:
                votedByMe ? IceColors.xpGreen : IceColors.bevelLight,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    McSlot(
                      size: 38,
                      accentColor: votedByMe ? IceColors.xpGreen : IceColors.gold,
                      padding: EdgeInsets.zero,
                      child: Icon(
                        votedByMe
                            ? CupertinoIcons.checkmark_seal_fill
                            : Icons.how_to_vote_rounded,
                        color: votedByMe ? IceColors.xpGreen : IceColors.gold,
                        size: 18,
                      ),
                    ),
                    const SizedBox(width: 9),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${c['name']} — ${c['title']}',
                            style: headingStyle(
                              fontSize: 11,
                              color: IceColors.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            c['perkTitle']?.toString() ?? '',
                            style: bodyStyle(
                              color: IceColors.iceCyan,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 6),
                    votedByMe
                        ? const RpgGoldButton.emerald(
                            label: 'Votat',
                            compact: true,
                            height: 34,
                            onPressed: null,
                          )
                        : RpgGoldButton.iron(
                            label: 'Votează',
                            compact: true,
                            height: 34,
                            onPressed: _busyKey != null
                                ? null
                                : () => _voteArchon(c['id']?.toString() ?? ''),
                          ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  c['perkDescription']?.toString() ?? '',
                  style: bodyStyle(
                    color: IceColors.textMuted,
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 9),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '$votes voturi',
                      style: monoStyle(fontSize: 10.5, color: IceColors.textMuted),
                    ),
                    Text(
                      '${votePct.toStringAsFixed(1)}%',
                      style: monoStyle(fontSize: 10.5, color: IceColors.goldLight),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                RpgProgressBar(
                  value: (votePct / 100).clamp(0.0, 1.0),
                  color: votedByMe ? IceColors.xpGreen : IceColors.gold,
                  height: 8,
                ),
              ],
            ),
          );
        }),
      ]),
    );
  }

  Widget _buildEventsSliver() {
    if (_events.isEmpty) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: CupertinoIcons.calendar,
          title: 'Calendar Sezon Gol',
          message: 'Nu există evenimente programate sau live în acest moment.',
        ),
      );
    }

    return SliverList(
      delegate: SliverChildBuilderDelegate(
        (context, index) {
          final ev = _events[index];
          final status = ev['status']?.toString() ?? 'scheduled';
          final isLive = status == 'live';
          final rsvped = ev['rsvpedByMe'] == true;
          final mult = (ev['multiplier'] as num?)?.toDouble() ?? 1.0;

          return IceCard(
            margin: const EdgeInsets.only(bottom: 10),
            borderColor: isLive ? IceColors.crimson : IceColors.bevelLight,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 3,
                      ),
                      decoration: mcFieldDecoration(
                        accent: isLive ? IceColors.crimson : IceColors.iceCyan,
                      ),
                      child: Text(
                        isLive
                            ? 'LIVE • ${mult}x'
                            : '${status.toUpperCase()} • ${mult}x',
                        style: monoStyle(
                          fontSize: 9.5,
                          color: isLive ? IceColors.crimson : IceColors.iceCyan,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        ev['title']?.toString() ?? '',
                        style: headingStyle(
                          fontSize: 11.5,
                          color: IceColors.goldLight,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  ev['description']?.toString() ?? '',
                  style: bodyStyle(
                    color: IceColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
                const RpgDivider(verticalPadding: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'RSVP: ${ev['rsvpCount'] ?? 0}',
                      style: monoStyle(fontSize: 11, color: IceColors.iceCyan),
                    ),
                    rsvped
                        ? RpgGoldButton.emerald(
                            label: 'Confirmat ✓',
                            compact: true,
                            height: 34,
                            onPressed: status == 'ended'
                                ? null
                                : () => _toggleRsvp(ev['id']?.toString() ?? ''),
                          )
                        : RpgGoldButton.iron(
                            label: 'Participă',
                            compact: true,
                            height: 34,
                            onPressed: status == 'ended'
                                ? null
                                : () => _toggleRsvp(ev['id']?.toString() ?? ''),
                          ),
                  ],
                ),
              ],
            ),
          );
        },
        childCount: _events.length,
      ),
    );
  }

  /// Sharp Minecraft beveled micro-action button for Extractor actions.
  Widget _miniBtn({
    required String label,
    required Color color,
    required bool enabled,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: enabled ? onTap : null,
      child: Opacity(
        opacity: enabled ? 1.0 : 0.42,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
          decoration: BoxDecoration(
            color: IceColors.slotBg,
            border: Border(
              top: BorderSide(color: color, width: 2),
              left: BorderSide(color: color, width: 2),
              right: const BorderSide(color: IceColors.bevelDark, width: 2),
              bottom: const BorderSide(color: IceColors.bevelDark, width: 2.5),
            ),
          ),
          child: Text(
            label.toUpperCase(),
            style: pixelStyle(
              color: color,
              fontSize: 7.5,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.25,
            ),
          ),
        ),
      ),
    );
  }
}
