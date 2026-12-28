import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:web_socket_channel/web_socket_channel.dart';

import '../core/api.dart';
import '../core/auth_provider.dart';
import '../core/theme.dart';

enum _SocialTab { chat, clans, bounties }

class SocialScreen extends ConsumerStatefulWidget {
  const SocialScreen({super.key});

  @override
  ConsumerState<SocialScreen> createState() => _SocialScreenState();
}

class _SocialScreenState extends ConsumerState<SocialScreen> {
  _SocialTab _tab = _SocialTab.chat;

  final _chatController = TextEditingController();
  final _chatScrollController = ScrollController();

  List<ChatMessage> _messages = const [];
  bool _loadingChat = true;
  bool _sendingChat = false;

  List<ClanItem> _clans = const [];
  List<BountyItem> _bounties = const [];
  bool _loadingLists = true;

  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _wsSub;
  Timer? _reconnectTimer;
  bool _wsConnected = false;
  bool _disposed = false;
  int _reconnectAttempts = 0;

  @override
  void initState() {
    super.initState();
    _loadChat();
    _loadLists();
    _connectWebSocket();
  }

  @override
  void dispose() {
    _disposed = true;
    _reconnectTimer?.cancel();
    _wsSub?.cancel();
    _channel?.sink.close();
    _chatController.dispose();
    _chatScrollController.dispose();
    super.dispose();
  }

  Future<void> _loadChat() async {
    try {
      final messages = await ref.read(apiProvider).chat();
      if (!mounted) return;
      setState(() {
        _messages = messages;
        _loadingChat = false;
      });
      _scrollToBottom(jump: true);
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingChat = false);
    }
  }

  Future<void> _loadLists() async {
    setState(() => _loadingLists = true);
    try {
      final api = ref.read(apiProvider);
      final results = await Future.wait<dynamic>([
        api.clans(),
        api.bounties(),
      ]);
      if (!mounted) return;
      setState(() {
        _clans = results[0] as List<ClanItem>;
        _bounties = results[1] as List<BountyItem>;
        _loadingLists = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() => _loadingLists = false);
      showLunarToast(context, extractError(err), isError: true);
    }
  }

  void _connectWebSocket() {
    if (_disposed) return;
    final token = ref.read(authTokenProvider);
    if (token == null || token.isEmpty) {
      return;
    }

    _wsSub?.cancel();
    _channel?.sink.close();

    try {
      final uri = buildWebSocketUri(token);
      final channel = WebSocketChannel.connect(uri);
      _channel = channel;

      if (mounted) {
        setState(() => _wsConnected = true);
      }
      _reconnectAttempts = 0;

      _wsSub = channel.stream.listen(
        _handleWsEvent,
        onError: (_) => _scheduleReconnect(),
        onDone: _scheduleReconnect,
        cancelOnError: true,
      );
    } catch (_) {
      _scheduleReconnect();
    }
  }

  void _handleWsEvent(dynamic raw) {
    if (_disposed) return;
    try {
      final decoded = jsonDecode(raw.toString());
      if (decoded is! Map) return;
      final type = decoded['type'];
      if (type == 'chat' && decoded['message'] is Map) {
        final msg = ChatMessage.fromJson(
          (decoded['message'] as Map).map((k, v) => MapEntry(k.toString(), v)),
        );
        _mergeMessage(msg);
      } else if (type == 'broadcast' && decoded['message'] is String) {
        final text = (decoded['message'] as String).trim();
        if (text.isNotEmpty && mounted) {
          showLunarToast(context, 'Anunț: $text');
        }
      }
    } catch (_) {
      // Ignore malformed WebSocket frames.
    }
  }

  void _scheduleReconnect() {
    if (_disposed) return;
    if (mounted && _wsConnected) {
      setState(() => _wsConnected = false);
    }
    _reconnectTimer?.cancel();
    final delayMs =
        math.min(10000, (1200 * math.pow(1.5, _reconnectAttempts)).round());
    _reconnectAttempts++;
    _reconnectTimer = Timer(Duration(milliseconds: delayMs), _connectWebSocket);
  }

  void _mergeMessage(ChatMessage incoming) {
    if (_messages.any((m) => m.id == incoming.id)) return;
    if (!mounted) return;
    setState(() {
      final next = [..._messages, incoming];
      _messages = next.length > 200 ? next.sublist(next.length - 200) : next;
    });
    _scrollToBottom();
  }

  void _scrollToBottom({bool jump = false}) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_chatScrollController.hasClients) return;
      final target = _chatScrollController.position.maxScrollExtent;
      if (jump) {
        _chatScrollController.jumpTo(target);
      } else {
        _chatScrollController.animateTo(
          target,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _sendChat() async {
    final text = _chatController.text.trim();
    if (text.isEmpty || _sendingChat) return;

    setState(() => _sendingChat = true);
    try {
      final msg = await ref.read(apiProvider).sendChat(text);
      _chatController.clear();
      _mergeMessage(msg);
      HapticFeedback.selectionClick();
    } catch (err) {
      if (!mounted) return;
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _sendingChat = false);
    }
  }

  Future<void> _openCreateClanSheet() async {
    final created = await showModalBottomSheet<ClanCreateResult>(
      context: context,
      isScrollControlled: true,
      backgroundColor: LunarColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (_) => const _CreateClanSheet(),
    );
    if (created == null || !mounted) return;
    ref.read(authProvider.notifier).updateUser(created.user);
    setState(() {
      _clans = [
        created.clan,
        ..._clans.where((c) => c.id != created.clan.id),
      ];
    });
    showLunarToast(
      context,
      'Clanul [${created.clan.tag}] ${created.clan.name} a fost creat.',
    );
  }

  Future<void> _openCreateBountySheet(int availableCoins) async {
    final created = await showModalBottomSheet<BountyCreateResult>(
      context: context,
      isScrollControlled: true,
      backgroundColor: LunarColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (_) => _CreateBountySheet(availableCoins: availableCoins),
    );
    if (created == null || !mounted) return;
    ref.read(authProvider.notifier).updateUser(created.user);
    setState(() {
      _bounties = [
        created.bounty,
        ..._bounties.where((b) => b.id != created.bounty.id),
      ];
    });
    showLunarToast(
      context,
      'Recompensă de ${formatNumber(created.bounty.amount)} pe ${created.bounty.target}.',
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;

    return Scaffold(
      backgroundColor: LunarColors.base,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Social',
                          style: LunarTheme.display(
                            size: 22,
                            weight: FontWeight.w700,
                          ),
                        ),
                      ),
                      LunarPill(
                        label: _wsConnected ? 'Live' : 'Reconectare',
                        dotColor: _wsConnected
                            ? LunarColors.online
                            : LunarColors.textSubtle,
                        textColor: LunarColors.textMuted,
                        backgroundColor: LunarColors.surface,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 5,
                        ),
                        fontSize: 11,
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: CupertinoSlidingSegmentedControl<_SocialTab>(
                      backgroundColor: LunarColors.surface,
                      thumbColor: LunarColors.elevated,
                      groupValue: _tab,
                      padding: const EdgeInsets.all(4),
                      children: {
                        _SocialTab.chat: _SocialSegment(
                          label: 'Chat',
                          active: _tab == _SocialTab.chat,
                        ),
                        _SocialTab.clans: _SocialSegment(
                          label: 'Clanuri',
                          active: _tab == _SocialTab.clans,
                        ),
                        _SocialTab.bounties: _SocialSegment(
                          label: 'Bounties',
                          active: _tab == _SocialTab.bounties,
                        ),
                      },
                      onValueChanged: (value) {
                        if (value == null) return;
                        HapticFeedback.selectionClick();
                        setState(() => _tab = value);
                      },
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: switch (_tab) {
                _SocialTab.chat => _ChatPane(
                    messages: _messages,
                    loading: _loadingChat,
                    sending: _sendingChat,
                    controller: _chatController,
                    scrollController: _chatScrollController,
                    onSend: _sendChat,
                  ),
                _SocialTab.clans => _ClansPane(
                    clans: _clans,
                    loading: _loadingLists,
                    onRefresh: _loadLists,
                    onCreateClan: _openCreateClanSheet,
                  ),
                _SocialTab.bounties => _BountiesPane(
                    bounties: _bounties,
                    loading: _loadingLists,
                    onRefresh: _loadLists,
                    onAddBounty: () => _openCreateBountySheet(user?.coins ?? 0),
                  ),
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _SocialSegment extends StatelessWidget {
  const _SocialSegment({required this.label, required this.active});

  final String label;
  final bool active;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Text(
        label,
        style: LunarTheme.body(
          size: 12.5,
          weight: FontWeight.w600,
          color: active ? LunarColors.textPrimary : LunarColors.textMuted,
        ),
      ),
    );
  }
}

class _ChatPane extends StatelessWidget {
  const _ChatPane({
    required this.messages,
    required this.loading,
    required this.sending,
    required this.controller,
    required this.scrollController,
    required this.onSend,
  });

  final List<ChatMessage> messages;
  final bool loading;
  final bool sending;
  final TextEditingController controller;
  final ScrollController scrollController;
  final VoidCallback onSend;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Expanded(
          child: loading
              ? const Center(
                  child: CupertinoActivityIndicator(color: LunarColors.ice),
                )
              : messages.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              CupertinoIcons.chat_bubble_2,
                              size: 28,
                              color: LunarColors.textSubtle,
                            ),
                            const SizedBox(height: 10),
                            Text(
                              'Chat-ul este liniștit momentan.',
                              style: LunarTheme.body(
                                size: 13.5,
                                color: LunarColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                    )
                  : ListView.separated(
                      controller: scrollController,
                      physics: const BouncingScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(16, 6, 16, 16),
                      itemCount: messages.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 14),
                      itemBuilder: (_, index) {
                        final msg = messages[index];
                        final role = RoleStyle.of(msg.role);
                        final showRole = msg.role != 'player';
                        return Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            PlayerAvatar(
                              username: msg.username,
                              size: 32,
                              radius: 9,
                            ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          msg.username,
                                          overflow: TextOverflow.ellipsis,
                                          style: LunarTheme.body(
                                            size: 13.5,
                                            weight: FontWeight.w600,
                                            color: LunarColors.textPrimary,
                                          ),
                                        ),
                                      ),
                                      if (showRole) ...[
                                        const SizedBox(width: 6),
                                        LunarPill(
                                          label: role.label,
                                          backgroundColor: role.backgroundColor,
                                          borderColor: role.borderColor,
                                          textColor: role.textColor,
                                          fontSize: 9.5,
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 6,
                                            vertical: 1.5,
                                          ),
                                        ),
                                      ],
                                      const SizedBox(width: 7),
                                      Text(
                                        formatClockTime(msg.createdAt),
                                        style: LunarTheme.mono(
                                          size: 10.5,
                                          color: LunarColors.textSubtle,
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    msg.text,
                                    style: LunarTheme.body(
                                      size: 13.5,
                                      color: LunarColors.textBody,
                                      height: 1.38,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        );
                      },
                    ),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
          decoration: BoxDecoration(
            color: LunarColors.recessed,
            border: Border(top: BorderSide(color: LunarColors.divider)),
          ),
          child: Row(
            children: [
              Expanded(
                child: LunarInput(
                  controller: controller,
                  placeholder: 'Scrie în chat-ul global...',
                  maxLength: 300,
                  backgroundColor: LunarColors.surface,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => onSend(),
                ),
              ),
              const SizedBox(width: 10),
              GestureDetector(
                onTap: sending ? null : onSend,
                child: Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: LunarColors.ice,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  alignment: Alignment.center,
                  child: sending
                      ? const CupertinoActivityIndicator(
                          radius: 8,
                          color: LunarColors.iceInk,
                        )
                      : const Icon(
                          CupertinoIcons.arrow_up,
                          size: 19,
                          color: LunarColors.iceInk,
                        ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ClansPane extends StatelessWidget {
  const _ClansPane({
    required this.clans,
    required this.loading,
    required this.onRefresh,
    required this.onCreateClan,
  });

  final List<ClanItem> clans;
  final bool loading;
  final Future<void> Function() onRefresh;
  final VoidCallback onCreateClan;

  @override
  Widget build(BuildContext context) {
    return CustomScrollView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      slivers: [
        CupertinoSliverRefreshControl(onRefresh: onRefresh),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
          sliver: SliverList.list(
            children: [
              LunarButton(
                label: 'Creează clan (500 coins)',
                icon: CupertinoIcons.plus,
                variant: LunarButtonVariant.iceTint,
                expand: true,
                onPressed: onCreateClan,
              ),
              const SizedBox(height: 14),
              if (loading && clans.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 42),
                  child: Center(
                    child: CupertinoActivityIndicator(color: LunarColors.ice),
                  ),
                )
              else if (clans.isEmpty)
                LunarCard(
                  padding: const EdgeInsets.symmetric(vertical: 34),
                  child: Center(
                    child: Text(
                      'Niciun clan activ încă.',
                      style: LunarTheme.body(
                        size: 13,
                        color: LunarColors.textMuted,
                      ),
                    ),
                  ),
                )
              else
                LunarCard(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  radius: 16,
                  child: Column(
                    children: [
                      for (var i = 0; i < clans.length; i++) ...[
                        if (i > 0) Divider(height: 1, color: LunarColors.divider),
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 13),
                          child: Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 7,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: LunarColors.ice.withValues(alpha: 0.10),
                                  borderRadius: BorderRadius.circular(7),
                                  border: Border.all(
                                    color:
                                        LunarColors.ice.withValues(alpha: 0.25),
                                  ),
                                ),
                                child: Text(
                                  clans[i].tag,
                                  style: LunarTheme.mono(
                                    size: 10.5,
                                    weight: FontWeight.w600,
                                    color: LunarColors.iceLight,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 11),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      clans[i].name,
                                      style: LunarTheme.body(
                                        size: 14,
                                        weight: FontWeight.w600,
                                        color: LunarColors.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      'Lider: ${clans[i].leader}',
                                      style: LunarTheme.body(
                                        size: 12,
                                        color: LunarColors.textSubtle,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  Text(
                                    '${clans[i].members} membri',
                                    style: LunarTheme.mono(
                                      size: 11.5,
                                      color: LunarColors.textBody,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    'Lv. ${clans[i].level}',
                                    style: LunarTheme.mono(
                                      size: 11,
                                      color: LunarColors.textSubtle,
                                    ),
                                  ),
                                ],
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
    );
  }
}

class _BountiesPane extends StatelessWidget {
  const _BountiesPane({
    required this.bounties,
    required this.loading,
    required this.onRefresh,
    required this.onAddBounty,
  });

  final List<BountyItem> bounties;
  final bool loading;
  final Future<void> Function() onRefresh;
  final VoidCallback onAddBounty;

  @override
  Widget build(BuildContext context) {
    return CustomScrollView(
      physics: const BouncingScrollPhysics(
        parent: AlwaysScrollableScrollPhysics(),
      ),
      slivers: [
        CupertinoSliverRefreshControl(onRefresh: onRefresh),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
          sliver: SliverList.list(
            children: [
              LunarButton(
                label: 'Pune bounty nou',
                icon: CupertinoIcons.plus,
                variant: LunarButtonVariant.primary,
                expand: true,
                onPressed: onAddBounty,
              ),
              const SizedBox(height: 14),
              if (loading && bounties.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 42),
                  child: Center(
                    child: CupertinoActivityIndicator(color: LunarColors.ice),
                  ),
                )
              else if (bounties.isEmpty)
                LunarCard(
                  padding: const EdgeInsets.symmetric(vertical: 34),
                  child: Center(
                    child: Text(
                      'Nu există recompense active.',
                      style: LunarTheme.body(
                        size: 13,
                        color: LunarColors.textMuted,
                      ),
                    ),
                  ),
                )
              else
                LunarCard(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  radius: 16,
                  child: Column(
                    children: [
                      for (var i = 0; i < bounties.length; i++) ...[
                        if (i > 0) Divider(height: 1, color: LunarColors.divider),
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          child: Row(
                            children: [
                              PlayerAvatar(
                                username: bounties[i].target,
                                size: 34,
                                radius: 9,
                              ),
                              const SizedBox(width: 11),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      bounties[i].target,
                                      style: LunarTheme.body(
                                        size: 14,
                                        weight: FontWeight.w600,
                                        color: LunarColors.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(height: 1),
                                    Text(
                                      'de ${bounties[i].placer}',
                                      style: LunarTheme.body(
                                        size: 11.5,
                                        color: LunarColors.textSubtle,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              LunarPill(
                                label: formatNumber(bounties[i].amount),
                                useMono: true,
                                dotColor: LunarColors.ice,
                                textColor: LunarColors.textPrimary,
                                backgroundColor: LunarColors.base,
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
    );
  }
}

class _CreateClanSheet extends ConsumerStatefulWidget {
  const _CreateClanSheet();

  @override
  ConsumerState<_CreateClanSheet> createState() => _CreateClanSheetState();
}

class _CreateClanSheetState extends ConsumerState<_CreateClanSheet> {
  final _nameController = TextEditingController();
  final _tagController = TextEditingController();
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _nameController.dispose();
    _tagController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = _nameController.text.trim();
    final tag = _tagController.text.trim().toUpperCase();
    if (name.length < 3 || tag.length < 2) {
      setState(() => _error = 'Introdu un nume (3+) și un tag (2–5 caractere).');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final result = await ref.read(apiProvider).createClan(name, tag);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      Navigator.of(context).pop(result);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = extractError(err);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final bottomSafe = MediaQuery.of(context).padding.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 14, 20, 20 + bottomInset + bottomSafe),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.16),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'Creează clan',
            style: LunarTheme.display(size: 19, weight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            'Cost fondare: 500 coins.',
            style: LunarTheme.body(size: 12.5, color: LunarColors.textMuted),
          ),
          const SizedBox(height: 16),
          LunarInput(
            controller: _nameController,
            placeholder: 'Nume clan (ex. Frostborn)',
            maxLength: 24,
            textInputAction: TextInputAction.next,
          ),
          const SizedBox(height: 11),
          LunarInput(
            controller: _tagController,
            placeholder: 'Tag (ex. ICE)',
            maxLength: 5,
            useMono: true,
            textCapitalization: TextCapitalization.characters,
            onSubmitted: (_) => _submit(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            Text(
              _error!,
              style: LunarTheme.body(size: 12, color: LunarColors.danger),
            ),
          ],
          const SizedBox(height: 16),
          LunarButton(
            label: 'Fondează clanul',
            expand: true,
            loading: _submitting,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

class _CreateBountySheet extends ConsumerStatefulWidget {
  const _CreateBountySheet({required this.availableCoins});

  final int availableCoins;

  @override
  ConsumerState<_CreateBountySheet> createState() => _CreateBountySheetState();
}

class _CreateBountySheetState extends ConsumerState<_CreateBountySheet> {
  final _targetController = TextEditingController();
  final _amountController = TextEditingController(text: '500');
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _targetController.dispose();
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final target = _targetController.text.trim();
    final amount = int.tryParse(_amountController.text.trim()) ?? 0;
    if (target.length < 3 || amount < 100) {
      setState(() => _error = 'Țintă validă (3+) și sumă minimă 100 coins.');
      return;
    }
    if (amount > widget.availableCoins) {
      setState(() => _error = 'Fonduri insuficiente pentru acest bounty.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final result = await ref.read(apiProvider).createBounty(target, amount);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      Navigator.of(context).pop(result);
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = extractError(err);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final bottomSafe = MediaQuery.of(context).padding.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 14, 20, 20 + bottomInset + bottomSafe),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.16),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'Pune bounty',
            style: LunarTheme.display(size: 19, weight: FontWeight.w700),
          ),
          const SizedBox(height: 4),
          Text(
            'Disponibil: ${formatNumber(widget.availableCoins)} coins',
            style: LunarTheme.mono(size: 12, color: LunarColors.textMuted),
          ),
          const SizedBox(height: 16),
          LunarInput(
            controller: _targetController,
            placeholder: 'Nume țintă (ex. ShadowVex)',
            maxLength: 16,
            textInputAction: TextInputAction.next,
          ),
          const SizedBox(height: 11),
          LunarInput(
            controller: _amountController,
            placeholder: 'Sumă (min. 100)',
            useMono: true,
            keyboardType: TextInputType.number,
            onSubmitted: (_) => _submit(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            Text(
              _error!,
              style: LunarTheme.body(size: 12, color: LunarColors.danger),
            ),
          ],
          const SizedBox(height: 16),
          LunarButton(
            label: 'Plasează recompensa',
            expand: true,
            loading: _submitting,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}
