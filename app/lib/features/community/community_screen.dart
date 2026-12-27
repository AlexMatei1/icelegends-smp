import 'dart:async';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timeago/timeago.dart' as timeago;
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ws/live_ws_service.dart';
import '../../shared/widgets/ice_widgets.dart';

class CommunityScreen extends ConsumerStatefulWidget {
  const CommunityScreen({super.key});

  @override
  ConsumerState<CommunityScreen> createState() => _CommunityScreenState();
}

class _CommunityScreenState extends ConsumerState<CommunityScreen> {
  int _segment = 0; // 0 Chat, 1 Bounties, 2 Clanuri, 3 Clasament
  bool _loading = true;
  bool _sendingChat = false;

  String _chatChannel = 'global';
  String _leaderboardMetric = 'glaci';

  List<Map<String, dynamic>> _messages = [];
  List<Map<String, dynamic>> _bounties = [];
  List<Map<String, dynamic>> _clans = [];
  List<Map<String, dynamic>> _leaderboard = [];

  final _chatCtrl = TextEditingController();
  final _chatScrollCtrl = ScrollController();
  StreamSubscription<LiveWsFrame>? _wsSub;

  @override
  void initState() {
    super.initState();
    _loadCurrentTab();
    _wsSub = LiveWsService.instance.frames.listen(_onWsFrame);
  }

  @override
  void dispose() {
    _wsSub?.cancel();
    _chatCtrl.dispose();
    _chatScrollCtrl.dispose();
    super.dispose();
  }

  void _onWsFrame(LiveWsFrame frame) {
    if (!mounted || frame.type != 'chat_message') return;
    final msg = frame.data;
    if (msg['channel']?.toString() != _chatChannel) return;
    final id = msg['id']?.toString();
    if (id != null && _messages.any((m) => m['id']?.toString() == id)) {
      return;
    }
    setState(() {
      _messages = [..._messages, msg];
      if (_messages.length > 100) {
        _messages.removeAt(0);
      }
    });
    _scrollChatToBottom();
  }

  void _scrollChatToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_chatScrollCtrl.hasClients) {
        _chatScrollCtrl.animateTo(
          _chatScrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _loadCurrentTab() async {
    setState(() => _loading = true);
    try {
      final dio = ApiClient.instance.dio;
      if (_segment == 0) {
        final res = await dio.get<Map<String, dynamic>>(
          '/api/chat',
          queryParameters: {'channel': _chatChannel, 'limit': 60},
        );
        final list = (res.data?['messages'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) {
          setState(() => _messages = list);
          _scrollChatToBottom();
        }
      } else if (_segment == 1) {
        final res = await dio.get<Map<String, dynamic>>(
          '/api/bounties',
          queryParameters: {'status': 'open'},
        );
        final list = (res.data?['bounties'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _bounties = list);
      } else if (_segment == 2) {
        final res = await dio.get<Map<String, dynamic>>('/api/clans');
        final list = (res.data?['clans'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _clans = list);
      } else {
        final res = await dio.get<Map<String, dynamic>>(
          '/api/leaderboard',
          queryParameters: {'metric': _leaderboardMetric, 'limit': 50},
        );
        final list = (res.data?['entries'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _leaderboard = list);
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _sendMessage() async {
    final text = _chatCtrl.text.trim();
    if (text.isEmpty || _sendingChat) return;
    setState(() => _sendingChat = true);
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/chat',
        data: {'channel': _chatChannel, 'content': text},
      );
      _chatCtrl.clear();
      final msg = res.data?['message'];
      if (mounted && msg is Map) {
        final m = Map<String, dynamic>.from(msg);
        final id = m['id']?.toString();
        if (id == null || !_messages.any((e) => e['id']?.toString() == id)) {
          setState(() => _messages = [..._messages, m]);
          _scrollChatToBottom();
        }
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _sendingChat = false);
    }
  }

  Future<void> _createBountyDialog() async {
    final targetCtrl = TextEditingController();
    final rewardCtrl = TextEditingController(text: '1000');
    final reasonCtrl = TextEditingController();

    final submitted = await showMcDialog<bool>(
      context: context,
      title: 'Plasează Bounty',
      accent: IceColors.crimson,
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          CupertinoTextField(
            controller: targetCtrl,
            placeholder: 'Username țintă',
            placeholderStyle: bodyStyle(color: IceColors.textMuted, fontSize: 12),
            style: bodyStyle(color: IceColors.textPrimary),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            decoration: mcFieldDecoration(),
          ),
          const SizedBox(height: 8),
          CupertinoTextField(
            controller: rewardCtrl,
            keyboardType: TextInputType.number,
            placeholder: 'Recompensă Glaci (min 500)',
            placeholderStyle: bodyStyle(color: IceColors.textMuted, fontSize: 12),
            style: monoStyle(color: IceColors.goldLight),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            decoration: mcFieldDecoration(),
          ),
          const SizedBox(height: 8),
          CupertinoTextField(
            controller: reasonCtrl,
            placeholder: 'Motiv (max 120 caractere)',
            placeholderStyle: bodyStyle(color: IceColors.textMuted, fontSize: 12),
            style: bodyStyle(color: IceColors.textPrimary),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            decoration: mcFieldDecoration(),
          ),
        ],
      ),
      actions: [
        RpgGoldButton.iron(
          label: 'Anulează',
          compact: true,
          onPressed: () => Navigator.of(context).pop(false),
        ),
        RpgGoldButton.crimson(
          label: 'Plasează',
          compact: true,
          onPressed: () => Navigator.of(context).pop(true),
        ),
      ],
    );

    final target = targetCtrl.text.trim();
    final reward = int.tryParse(rewardCtrl.text.trim()) ?? 0;
    final reason = reasonCtrl.text.trim();
    targetCtrl.dispose();
    rewardCtrl.dispose();
    reasonCtrl.dispose();

    if (submitted != true || target.isEmpty || reward < 500) return;

    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/bounties',
        data: {
          'targetUsername': target,
          'rewardGlaci': reward,
          'reason': reason.isEmpty ? 'Contract de vânătoare' : reason,
        },
      );
      final purse = (res.data?['purseGlaci'] as num?)?.toInt();
      if (purse != null) {
        ref.read(authProvider.notifier).updatePurseGlaci(purse);
      }
      if (mounted) {
        showIceToast(context, 'Recompensă plasată pe $target!');
        await _loadCurrentTab();
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    }
  }

  Future<void> _createClanDialog() async {
    final nameCtrl = TextEditingController();
    final tagCtrl = TextEditingController();
    final descCtrl = TextEditingController();

    final submitted = await showMcDialog<bool>(
      context: context,
      title: 'Fondează Clan (5K G)',
      accent: IceColors.gold,
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          CupertinoTextField(
            controller: nameCtrl,
            placeholder: 'Nume clan (3-24)',
            placeholderStyle: bodyStyle(color: IceColors.textMuted, fontSize: 12),
            style: bodyStyle(color: IceColors.textPrimary),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            decoration: mcFieldDecoration(),
          ),
          const SizedBox(height: 8),
          CupertinoTextField(
            controller: tagCtrl,
            placeholder: 'TAG (2-5 A-Z0-9)',
            placeholderStyle: bodyStyle(color: IceColors.textMuted, fontSize: 12),
            style: monoStyle(color: IceColors.goldLight),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            decoration: mcFieldDecoration(),
          ),
          const SizedBox(height: 8),
          CupertinoTextField(
            controller: descCtrl,
            placeholder: 'Descriere (opțional)',
            placeholderStyle: bodyStyle(color: IceColors.textMuted, fontSize: 12),
            style: bodyStyle(color: IceColors.textPrimary),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
            decoration: mcFieldDecoration(),
          ),
        ],
      ),
      actions: [
        RpgGoldButton.iron(
          label: 'Anulează',
          compact: true,
          onPressed: () => Navigator.of(context).pop(false),
        ),
        RpgGoldButton(
          label: 'Creează',
          compact: true,
          onPressed: () => Navigator.of(context).pop(true),
        ),
      ],
    );

    final name = nameCtrl.text.trim();
    final tag = tagCtrl.text.trim().toUpperCase();
    final desc = descCtrl.text.trim();
    nameCtrl.dispose();
    tagCtrl.dispose();
    descCtrl.dispose();

    if (submitted != true || name.length < 3 || tag.length < 2) return;

    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/clans',
        data: {
          'name': name,
          'tag': tag,
          if (desc.isNotEmpty) 'description': desc,
        },
      );
      final purse = (res.data?['purseGlaci'] as num?)?.toInt();
      if (purse != null) {
        ref.read(authProvider.notifier).updatePurseGlaci(purse);
      }
      await ref.read(authProvider.notifier).refreshMe();
      if (mounted) {
        showIceToast(context, 'Clanul [$tag] $name a fost fondat!');
        await _loadCurrentTab();
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    }
  }

  Future<void> _joinClan(String clanId) async {
    try {
      await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/clans/$clanId/join',
        data: const <String, dynamic>{},
      );
      await ref.read(authProvider.notifier).refreshMe();
      if (mounted) {
        showIceToast(context, 'Te-ai alăturat clanului!');
        await _loadCurrentTab();
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    }
  }

  Future<void> _leaveClan() async {
    try {
      await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/clans/leave',
        data: const <String, dynamic>{},
      );
      await ref.read(authProvider.notifier).refreshMe();
      if (mounted) {
        showIceToast(context, 'Ai părăsit clanul.');
        await _loadCurrentTab();
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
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
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'TAVERNA & SOCIAL',
                          style: headingStyle(
                            fontSize: 15.5,
                            color: IceColors.goldLight,
                            letterSpacing: 0.6,
                          ),
                        ),
                      ),
                      if (_segment == 1)
                        RpgGoldButton.crimson(
                          label: '+ Bounty',
                          compact: true,
                          height: 32,
                          onPressed: _createBountyDialog,
                        )
                      else if (_segment == 2)
                        RpgGoldButton(
                          label: user?.clanId != null ? 'Părăsește' : '+ Clan',
                          compact: true,
                          height: 32,
                          onPressed: user?.clanId != null
                              ? _leaveClan
                              : _createClanDialog,
                        ),
                    ],
                  ),
                  const RpgDivider(verticalPadding: 8),
                  RpgSegmentedBar(
                    labels: const ['Chat', 'Bounty', 'Clanuri', 'Top'],
                    selectedIndex: _segment,
                    activeAccent: const Color(0xFF38BDF8),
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
              child: _segment == 0
                  ? _buildChatView(user)
                  : CustomScrollView(
                      physics: const BouncingScrollPhysics(
                        parent: AlwaysScrollableScrollPhysics(),
                      ),
                      slivers: [
                        CupertinoSliverRefreshControl(
                          onRefresh: _loadCurrentTab,
                        ),
                        SliverPadding(
                          padding: EdgeInsets.fromLTRB(14, 4, 14, bottomPad),
                          sliver: _buildNonChatSliver(user),
                        ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildChatView(UserSummary? user) {
    final channels = [
      ('global', 'Global'),
      ('trade', 'Trade'),
      ('clan', 'Clan'),
      if (user?.isStaff == true) ('staff', 'Staff'),
    ];
    final composerBottom = MediaQuery.of(context).padding.bottom + 106;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: SizedBox(
            height: 32,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: channels.length,
              separatorBuilder: (_, __) => const SizedBox(width: 6),
              itemBuilder: (_, idx) {
                final (key, label) = channels[idx];
                return RpgChip(
                  label: '#$label',
                  selected: _chatChannel == key,
                  activeColor: IceColors.iceCyan,
                  mono: true,
                  onTap: () {
                    setState(() => _chatChannel = key);
                    _loadCurrentTab();
                  },
                );
              },
            ),
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: _loading
              ? const Center(
                  child: CupertinoActivityIndicator(color: IceColors.gold),
                )
              : _messages.isEmpty
                  ? const IceEmptyState(
                      icon: CupertinoIcons.chat_bubble_2_fill,
                      title: 'Canal liniștit',
                      message: 'Trimite primul mesaj [iPhone] ↔ Minecraft!',
                    )
                  : ListView.builder(
                      controller: _chatScrollCtrl,
                      padding: const EdgeInsets.fromLTRB(14, 4, 14, 10),
                      itemCount: _messages.length,
                      itemBuilder: (_, idx) {
                        final m = _messages[idx];
                        final role = m['senderRole']?.toString() ?? 'player';
                        final tag = m['clanTag']?.toString();
                        final rCol = roleColor(role);
                        final ts = DateTime.tryParse(
                          m['createdAt']?.toString() ?? '',
                        );

                        return IceCard(
                          margin: const EdgeInsets.only(bottom: 7),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 8,
                          ),
                          showRivets: false,
                          borderColor: rCol.withValues(alpha: 0.45),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  if (tag != null && tag.isNotEmpty)
                                    Text(
                                      '[$tag] ',
                                      style: monoStyle(
                                        fontSize: 10.5,
                                        color: IceColors.goldLight,
                                      ),
                                    ),
                                  Text(
                                    m['senderUsername']?.toString() ?? '',
                                    style: pixelStyle(
                                      color: rCol,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 8.8,
                                      letterSpacing: 0.25,
                                    ),
                                  ),
                                  const Spacer(),
                                  if (ts != null)
                                    Text(
                                      timeago.format(ts, locale: 'ro'),
                                      style: bodyStyle(
                                        color: IceColors.textMuted,
                                        fontSize: 10,
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                m['content']?.toString() ?? '',
                                style: bodyStyle(
                                  color: IceColors.textPrimary,
                                  fontSize: 13,
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
        ),
        Container(
          padding: EdgeInsets.fromLTRB(14, 8, 14, composerBottom),
          decoration: const BoxDecoration(
            color: IceColors.deepslate,
            border: Border(top: BorderSide(color: IceColors.bevelLight, width: 2)),
          ),
          child: Row(
            children: [
              Expanded(
                child: CupertinoTextField(
                  controller: _chatCtrl,
                  placeholder: 'Mesaj în #$_chatChannel ↔ MC...',
                  placeholderStyle: bodyStyle(
                    color: IceColors.textMuted,
                    fontSize: 12.5,
                  ),
                  style: bodyStyle(
                    color: IceColors.textPrimary,
                    fontSize: 13,
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 11,
                    vertical: 10,
                  ),
                  decoration: mcFieldDecoration(),
                  onSubmitted: (_) => _sendMessage(),
                ),
              ),
              const SizedBox(width: 8),
              RpgGoldButton(
                label: 'Trimite',
                compact: true,
                height: 39,
                loading: _sendingChat,
                onPressed: _sendMessage,
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildNonChatSliver(UserSummary? user) {
    if (_loading) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: Center(
          child: CupertinoActivityIndicator(color: IceColors.gold),
        ),
      );
    }

    if (_segment == 1) {
      if (_bounties.isEmpty) {
        return const SliverFillRemaining(
          hasScrollBody: false,
          child: IceEmptyState(
            icon: Icons.gps_fixed_rounded,
            title: 'Bounty Board Gol',
            message: 'Nu există recompense active pe capul niciunui jucător.',
          ),
        );
      }
      return SliverList(
        delegate: SliverChildBuilderDelegate(
          (_, idx) {
            final b = _bounties[idx];
            final reward = (b['rewardGlaci'] as num?)?.toInt() ?? 0;
            return IceCard(
              margin: const EdgeInsets.only(bottom: 10),
              borderColor: IceColors.crimson,
              child: Row(
                children: [
                  const McSlot(
                    size: 42,
                    accentColor: IceColors.crimson,
                    padding: EdgeInsets.zero,
                    child: Icon(
                      Icons.gps_fixed_rounded,
                      color: IceColors.crimson,
                      size: 19,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'ȚINTĂ: ${b['targetUsername']}',
                          style: headingStyle(
                            fontSize: 11.5,
                            color: IceColors.crimson,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          b['reason']?.toString() ?? '',
                          style: bodyStyle(
                            color: IceColors.textSecondary,
                            fontSize: 12,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Plasat de ${b['creatorUsername']}',
                          style: bodyStyle(
                            color: IceColors.textMuted,
                            fontSize: 10.5,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 5,
                    ),
                    decoration: mcFieldDecoration(accent: IceColors.gold),
                    child: Text(
                      '${formatGlaci(reward)} G',
                      style: monoStyle(
                        fontSize: 12,
                        color: IceColors.goldLight,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
          childCount: _bounties.length,
        ),
      );
    }

    if (_segment == 2) {
      if (_clans.isEmpty) {
        return const SliverFillRemaining(
          hasScrollBody: false,
          child: IceEmptyState(
            icon: Icons.groups_rounded,
            title: 'Niciun Clan Fondat',
            message: 'Fii primul care fondează un clan pe IceLegends!',
          ),
        );
      }
      return SliverList(
        delegate: SliverChildBuilderDelegate(
          (_, idx) {
            final c = _clans[idx];
            final id = c['id']?.toString() ?? '';
            final isMyClan = user?.clanId == id;
            return IceCard(
              margin: const EdgeInsets.only(bottom: 10),
              borderColor:
                  isMyClan ? IceColors.xpGreen : IceColors.bevelLight,
              child: Row(
                children: [
                  McSlot(
                    size: 42,
                    accentColor: isMyClan ? IceColors.xpGreen : IceColors.gold,
                    padding: EdgeInsets.zero,
                    child: Text(
                      c['tag']?.toString() ?? '?',
                      style: pixelStyle(
                        fontSize: 8.5,
                        color: isMyClan ? IceColors.xpGreen : IceColors.goldLight,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '[${c['tag']}] ${c['name']}',
                          style: headingStyle(
                            fontSize: 11.5,
                            color: IceColors.goldLight,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Lider: ${c['leaderUsername']} • Membri: ${c['memberCount']}/${c['maxMembers']} • Lvl ${c['level']}',
                          style: bodyStyle(
                            color: IceColors.textMuted,
                            fontSize: 11,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Trezorerie: ${formatCompactGlaci((c['treasuryGlaci'] as num?)?.toInt() ?? 0)} G • ${c['warWins']}W-${c['warLosses']}L',
                          style: monoStyle(
                            fontSize: 10,
                            color: IceColors.iceCyan,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  if (user?.clanId == null)
                    RpgGoldButton(
                      label: 'Intră',
                      compact: true,
                      height: 34,
                      onPressed: () => _joinClan(id),
                    )
                  else if (isMyClan)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 4,
                      ),
                      decoration: mcFieldDecoration(accent: IceColors.xpGreen),
                      child: Text(
                        'CLANUL\nTĂU',
                        textAlign: TextAlign.center,
                        style: pixelStyle(
                          color: IceColors.xpGreen,
                          fontSize: 6.5,
                        ),
                      ),
                    ),
                ],
              ),
            );
          },
          childCount: _clans.length,
        ),
      );
    }

    const metrics = [
      ('glaci', 'Glaci'),
      ('level', 'Nivel'),
      ('reputation', 'Reputație'),
      ('hunts', 'Vânătoare'),
    ];

    return SliverList(
      delegate: SliverChildListDelegate([
        SizedBox(
          height: 32,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: metrics.length,
            separatorBuilder: (_, __) => const SizedBox(width: 6),
            itemBuilder: (_, idx) {
              final (key, label) = metrics[idx];
              return RpgChip(
                label: label.toUpperCase(),
                selected: _leaderboardMetric == key,
                activeColor: IceColors.goldLight,
                onTap: () {
                  setState(() => _leaderboardMetric = key);
                  _loadCurrentTab();
                },
              );
            },
          ),
        ),
        const SizedBox(height: 10),
        ..._leaderboard.map((e) {
          final rank = (e['rank'] as num?)?.toInt() ?? 0;
          final metricVal = (e['metricValue'] as num?)?.toInt() ?? 0;
          final rankColor = rank == 1
              ? IceColors.goldLight
              : rank == 2
                  ? IceColors.textPrimary
                  : rank == 3
                      ? IceColors.emberWarn
                      : IceColors.textMuted;
          final tag = e['clanTag']?.toString();

          return IceCard(
            margin: const EdgeInsets.only(bottom: 7),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            showRivets: rank <= 3,
            borderColor: rank <= 3 ? rankColor : IceColors.bevelLight,
            child: Row(
              children: [
                McSlot(
                  size: 36,
                  accentColor: rank <= 3 ? rankColor : null,
                  showRarityBar: rank <= 3,
                  padding: EdgeInsets.zero,
                  child: Text(
                    '#$rank',
                    style: monoStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w800,
                      color: rankColor,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${(tag != null && tag.isNotEmpty) ? '[$tag] ' : ''}${e['displayName']}',
                        style: headingStyle(
                          fontSize: 11,
                          color: IceColors.textPrimary,
                        ),
                      ),
                      Text(
                        '@${e['username']} • Lvl ${e['level']}',
                        style: bodyStyle(
                          color: IceColors.textMuted,
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
                Text(
                  formatGlaci(metricVal),
                  style: monoStyle(fontSize: 12.5, color: IceColors.goldLight),
                ),
              ],
            ),
          );
        }),
      ]),
    );
  }
}
