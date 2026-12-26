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

    final submitted = await showCupertinoDialog<bool>(
      context: context,
      builder: (ctx) => CupertinoAlertDialog(
        title: const Text('Plasează Recompensă (Bounty)'),
        content: Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Column(
            children: [
              CupertinoTextField(
                controller: targetCtrl,
                placeholder: 'Username țintă',
                style: const TextStyle(color: IceColors.textPrimary),
              ),
              const SizedBox(height: 8),
              CupertinoTextField(
                controller: rewardCtrl,
                keyboardType: TextInputType.number,
                placeholder: 'Recompensă Glaci (min 500)',
                style: monoStyle(),
              ),
              const SizedBox(height: 8),
              CupertinoTextField(
                controller: reasonCtrl,
                placeholder: 'Motiv (max 120 caractere)',
                style: const TextStyle(color: IceColors.textPrimary),
              ),
            ],
          ),
        ),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Anulează'),
          ),
          CupertinoDialogAction(
            isDefaultAction: true,
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Plasează'),
          ),
        ],
      ),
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

    final submitted = await showCupertinoDialog<bool>(
      context: context,
      builder: (ctx) => CupertinoAlertDialog(
        title: const Text('Fondează Clan (5.000 Glaci)'),
        content: Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Column(
            children: [
              CupertinoTextField(
                controller: nameCtrl,
                placeholder: 'Nume clan (3-24)',
                style: const TextStyle(color: IceColors.textPrimary),
              ),
              const SizedBox(height: 8),
              CupertinoTextField(
                controller: tagCtrl,
                placeholder: 'TAG (2-5 A-Z0-9)',
                style: monoStyle(),
              ),
              const SizedBox(height: 8),
              CupertinoTextField(
                controller: descCtrl,
                placeholder: 'Descriere (opțional)',
                style: const TextStyle(color: IceColors.textPrimary),
              ),
            ],
          ),
        ),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Anulează'),
          ),
          CupertinoDialogAction(
            isDefaultAction: true,
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Creează'),
          ),
        ],
      ),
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

    return IceBackground(
      child: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text('COMUNITATE', style: headingStyle(fontSize: 19)),
                      ),
                      if (_segment == 1)
                        CupertinoButton(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          color: IceColors.crimson.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(9),
                          onPressed: _createBountyDialog,
                          child: const Text(
                            '+ Bounty',
                            style: TextStyle(
                              color: IceColors.crimson,
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                            ),
                          ),
                        )
                      else if (_segment == 2)
                        CupertinoButton(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          color: IceColors.iceCyan.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(9),
                          onPressed: user?.clanId != null
                              ? _leaveClan
                              : _createClanDialog,
                          child: Text(
                            user?.clanId != null ? 'Părăsește' : '+ Clan',
                            style: const TextStyle(
                              color: IceColors.iceCyan,
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  CupertinoSlidingSegmentedControl<int>(
                    groupValue: _segment,
                    backgroundColor: IceColors.bgSurface,
                    thumbColor: IceColors.iceCyan.withValues(alpha: 0.24),
                    children: const {
                      0: Padding(
                        padding: EdgeInsets.symmetric(vertical: 7),
                        child: Text('Chat Live', style: TextStyle(fontSize: 11)),
                      ),
                      1: Padding(
                        padding: EdgeInsets.symmetric(vertical: 7),
                        child: Text('Bounty', style: TextStyle(fontSize: 11)),
                      ),
                      2: Padding(
                        padding: EdgeInsets.symmetric(vertical: 7),
                        child: Text('Clanuri', style: TextStyle(fontSize: 11)),
                      ),
                      3: Padding(
                        padding: EdgeInsets.symmetric(vertical: 7),
                        child: Text('Top', style: TextStyle(fontSize: 11)),
                      ),
                    },
                    onValueChanged: (val) {
                      if (val == null || val == _segment) return;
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
                          padding: const EdgeInsets.fromLTRB(16, 4, 16, 100),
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

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: SizedBox(
            height: 34,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: channels.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, idx) {
                final (key, label) = channels[idx];
                final active = _chatChannel == key;
                return GestureDetector(
                  onTap: () {
                    setState(() => _chatChannel = key);
                    _loadCurrentTab();
                  },
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: active
                          ? IceColors.iceCyan.withValues(alpha: 0.2)
                          : IceColors.bgSurface,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color:
                            active ? IceColors.iceCyan : IceColors.borderFrost,
                      ),
                    ),
                    child: Text(
                      '#$label',
                      style: TextStyle(
                        color: active
                            ? IceColors.iceCyan
                            : IceColors.textSecondary,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: _loading
              ? const Center(child: CupertinoActivityIndicator())
              : _messages.isEmpty
                  ? const IceEmptyState(
                      icon: CupertinoIcons.chat_bubble_2_fill,
                      title: 'Canal liniștit',
                      message: 'Trimite primul mesaj [iPhone] ↔ Minecraft!',
                    )
                  : ListView.builder(
                      controller: _chatScrollCtrl,
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
                      itemCount: _messages.length,
                      itemBuilder: (_, idx) {
                        final m = _messages[idx];
                        final role = m['senderRole']?.toString() ?? 'player';
                        final tag = m['clanTag']?.toString();
                        final ts = DateTime.tryParse(
                          m['createdAt']?.toString() ?? '',
                        );

                        return IceCard(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 9,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  if (tag != null && tag.isNotEmpty)
                                    Text(
                                      '[$tag] ',
                                      style: monoStyle(
                                        fontSize: 11,
                                        color: IceColors.gold,
                                      ),
                                    ),
                                  Text(
                                    m['senderUsername']?.toString() ?? '',
                                    style: TextStyle(
                                      color: roleColor(role),
                                      fontWeight: FontWeight.w700,
                                      fontSize: 13,
                                    ),
                                  ),
                                  const Spacer(),
                                  if (ts != null)
                                    Text(
                                      timeago.format(ts, locale: 'ro'),
                                      style: const TextStyle(
                                        color: IceColors.textMuted,
                                        fontSize: 10,
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                m['content']?.toString() ?? '',
                                style: const TextStyle(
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
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 92),
          decoration: const BoxDecoration(
            color: IceColors.bgSurface,
            border: Border(top: BorderSide(color: IceColors.borderFrost)),
          ),
          child: Row(
            children: [
              Expanded(
                child: CupertinoTextField(
                  controller: _chatCtrl,
                  placeholder: 'Mesaj în #$_chatChannel [iPhone] ↔ MC...',
                  placeholderStyle: const TextStyle(
                    color: IceColors.textMuted,
                    fontSize: 13,
                  ),
                  style: const TextStyle(
                    color: IceColors.textPrimary,
                    fontSize: 14,
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: IceColors.bgElevated,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: IceColors.borderFrost),
                  ),
                  onSubmitted: (_) => _sendMessage(),
                ),
              ),
              const SizedBox(width: 8),
              CupertinoButton(
                padding: const EdgeInsets.all(10),
                color: IceColors.iceCyan,
                borderRadius: BorderRadius.circular(12),
                onPressed: _sendingChat ? null : _sendMessage,
                child: _sendingChat
                    ? const CupertinoActivityIndicator(
                        radius: 9,
                        color: IceColors.bgDeep,
                      )
                    : const Icon(
                        CupertinoIcons.paperplane_fill,
                        color: IceColors.bgDeep,
                        size: 18,
                      ),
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
        child: Center(child: CupertinoActivityIndicator()),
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
              borderColor: IceColors.crimson.withValues(alpha: 0.35),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Țintă: ${b['targetUsername']}',
                          style: headingStyle(
                            fontSize: 15,
                            color: IceColors.crimson,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          b['reason']?.toString() ?? '',
                          style: const TextStyle(
                            color: IceColors.textSecondary,
                            fontSize: 12,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Plasat de ${b['creatorUsername']}',
                          style: const TextStyle(
                            color: IceColors.textMuted,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Text(
                    '${formatGlaci(reward)} G',
                    style: monoStyle(
                      fontSize: 14,
                      color: IceColors.gold,
                      fontWeight: FontWeight.w800,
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
              borderColor: isMyClan
                  ? IceColors.mint.withValues(alpha: 0.5)
                  : IceColors.borderFrost,
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '[${c['tag']}] ${c['name']}',
                          style: headingStyle(fontSize: 15),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Lider: ${c['leaderUsername']} • Membri: ${c['memberCount']}/${c['maxMembers']} • Lvl ${c['level']}',
                          style: const TextStyle(
                            color: IceColors.textMuted,
                            fontSize: 11,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Trezorerie: ${formatCompactGlaci((c['treasuryGlaci'] as num?)?.toInt() ?? 0)} G • Războaie: ${c['warWins']}W-${c['warLosses']}L',
                          style: monoStyle(fontSize: 11, color: IceColors.frost),
                        ),
                      ],
                    ),
                  ),
                  if (user?.clanId == null)
                    CupertinoButton(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 7,
                      ),
                      color: IceColors.iceCyan,
                      borderRadius: BorderRadius.circular(9),
                      onPressed: () => _joinClan(id),
                      child: const Text(
                        'Intră',
                        style: TextStyle(
                          color: IceColors.bgDeep,
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                        ),
                      ),
                    )
                  else if (isMyClan)
                    const Text(
                      'CLANUL TĂU',
                      style: TextStyle(
                        color: IceColors.mint,
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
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
          height: 34,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: metrics.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, idx) {
              final (key, label) = metrics[idx];
              final active = _leaderboardMetric == key;
              return GestureDetector(
                onTap: () {
                  setState(() => _leaderboardMetric = key);
                  _loadCurrentTab();
                },
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: active
                        ? IceColors.gold.withValues(alpha: 0.2)
                        : IceColors.bgSurface,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(
                      color: active ? IceColors.gold : IceColors.borderFrost,
                    ),
                  ),
                  child: Text(
                    label,
                    style: TextStyle(
                      color: active ? IceColors.gold : IceColors.textSecondary,
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 12),
        ..._leaderboard.map((e) {
          final rank = (e['rank'] as num?)?.toInt() ?? 0;
          final metricVal = (e['metricValue'] as num?)?.toInt() ?? 0;
          final rankColor = rank == 1
              ? IceColors.gold
              : rank == 2
                  ? IceColors.textPrimary
                  : rank == 3
                      ? IceColors.emberWarn
                      : IceColors.textMuted;
          final tag = e['clanTag']?.toString();

          return IceCard(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            borderColor: rank <= 3
                ? rankColor.withValues(alpha: 0.4)
                : IceColors.borderFrost,
            child: Row(
              children: [
                SizedBox(
                  width: 34,
                  child: Text(
                    '#$rank',
                    style: monoStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w800,
                      color: rankColor,
                    ),
                  ),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${(tag != null && tag.isNotEmpty) ? '[$tag] ' : ''}${e['displayName']}',
                        style: headingStyle(fontSize: 14),
                      ),
                      Text(
                        '@${e['username']} • Lvl ${e['level']}',
                        style: const TextStyle(
                          color: IceColors.textMuted,
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
                Text(
                  formatGlaci(metricVal),
                  style: monoStyle(fontSize: 13, color: IceColors.iceCyan),
                ),
              ],
            ),
          );
        }),
      ]),
    );
  }
}
