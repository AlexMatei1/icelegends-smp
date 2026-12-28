import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/auth_provider.dart';
import '../core/theme.dart';

class _ConsoleEntry {
  const _ConsoleEntry({
    required this.command,
    required this.output,
    required this.ok,
    required this.time,
  });

  final String command;
  final String output;
  final bool ok;
  final String time;
}

class AdminScreen extends ConsumerStatefulWidget {
  const AdminScreen({super.key});

  @override
  ConsumerState<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends ConsumerState<AdminScreen> {
  final _broadcastController = TextEditingController();
  final _commandController = TextEditingController();
  final _playerSearchController = TextEditingController();

  AdminStats? _stats;
  bool _loading = true;
  bool _sendingBroadcast = false;
  bool _runningCommand = false;
  String? _error;

  final List<_ConsoleEntry> _logs = [];

  @override
  void initState() {
    super.initState();
    _loadStats();
  }

  @override
  void dispose() {
    _broadcastController.dispose();
    _commandController.dispose();
    _playerSearchController.dispose();
    super.dispose();
  }

  Future<void> _loadStats({bool silent = false}) async {
    if (!silent && mounted) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final stats = await ref.read(apiProvider).adminStats();
      if (!mounted) return;
      setState(() {
        _stats = stats;
        _loading = false;
        _error = null;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = extractError(err);
      });
    }
  }

  Future<void> _sendBroadcast() async {
    final msg = _broadcastController.text.trim();
    if (msg.isEmpty || _sendingBroadcast) return;
    setState(() => _sendingBroadcast = true);
    try {
      await ref.read(apiProvider).adminBroadcast(msg);
      _broadcastController.clear();
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      showLunarToast(context, 'Anunțul global a fost trimis.');
    } catch (err) {
      if (!mounted) return;
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _sendingBroadcast = false);
    }
  }

  Future<void> _runCommand([String? preset]) async {
    final command = (preset ?? _commandController.text).trim();
    if (command.isEmpty || _runningCommand) return;

    setState(() => _runningCommand = true);
    final now = DateTime.now();
    final time =
        '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}:${now.second.toString().padLeft(2, '0')}';

    try {
      final output = await ref.read(apiProvider).adminConsole(command);
      if (!mounted) return;
      HapticFeedback.selectionClick();
      setState(() {
        _logs.add(
          _ConsoleEntry(
            command: command,
            output: output.isEmpty ? '(fără răspuns)' : output,
            ok: true,
            time: time,
          ),
        );
        if (_logs.length > 50) _logs.removeAt(0);
        if (preset == null) _commandController.clear();
      });
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      setState(() {
        _logs.add(
          _ConsoleEntry(
            command: command,
            output: extractError(err),
            ok: false,
            time: time,
          ),
        );
        if (_logs.length > 50) _logs.removeAt(0);
      });
    } finally {
      if (mounted) setState(() => _runningCommand = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    final canConsole = user?.canRunConsole ?? false;
    final stats = _stats;
    final query = _playerSearchController.text.trim().toLowerCase();
    final players = (stats?.players ?? const <AdminPlayer>[]).where((p) {
      if (query.isEmpty) return true;
      return p.username.toLowerCase().contains(query) ||
          p.role.toLowerCase().contains(query);
    }).toList(growable: false);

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
              onRefresh: () => _loadStats(silent: true),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              sliver: SliverList.list(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Staff Console',
                          style: LunarTheme.display(
                            size: 22,
                            weight: FontWeight.w700,
                          ),
                        ),
                      ),
                      LunarPill(
                        label: stats?.rconConnected == true ? 'RCON' : 'No RCON',
                        dotColor: stats?.rconConnected == true
                            ? LunarColors.online
                            : LunarColors.textSubtle,
                        textColor: stats?.rconConnected == true
                            ? LunarColors.textPrimary
                            : LunarColors.textMuted,
                        backgroundColor: LunarColors.surface,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 5,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  if (_loading && stats == null)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 48),
                      child: Center(
                        child: CupertinoActivityIndicator(color: LunarColors.ice),
                      ),
                    )
                  else if (_error != null && stats == null)
                    LunarCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        children: [
                          Text(
                            _error!,
                            style: LunarTheme.body(
                              size: 13,
                              color: LunarColors.danger,
                            ),
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 12),
                          LunarButton(
                            label: 'Reîncearcă',
                            variant: LunarButtonVariant.secondary,
                            onPressed: _loadStats,
                          ),
                        ],
                      ),
                    )
                  else ...[
                    Row(
                      children: [
                        Expanded(
                          child: _StatCard(
                            label: 'Jucători',
                            value: formatNumber(stats?.totalUsers ?? 0),
                          ),
                        ),
                        const SizedBox(width: 9),
                        Expanded(
                          child: _StatCard(
                            label: 'TPS',
                            value: (stats?.tps ?? 20.0).toStringAsFixed(1),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 9),
                    _StatCard(
                      label: 'Monede în economie',
                      value: formatNumber(stats?.totalCoins ?? 0),
                    ),
                    const SizedBox(height: 16),
                    LunarCard(
                      padding: const EdgeInsets.all(16),
                      radius: 16,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              const Icon(
                                CupertinoIcons.antenna_radiowaves_left_right,
                                size: 16,
                                color: LunarColors.ice,
                              ),
                              const SizedBox(width: 8),
                              Text(
                                'Anunț global',
                                style: LunarTheme.display(
                                  size: 15.5,
                                  weight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 11),
                          LunarInput(
                            controller: _broadcastController,
                            placeholder: 'Mesaj către toți jucătorii...',
                            maxLength: 300,
                            onSubmitted: (_) => _sendBroadcast(),
                          ),
                          const SizedBox(height: 10),
                          LunarButton(
                            label: 'Trimite anunț',
                            variant: LunarButtonVariant.accent,
                            loading: _sendingBroadcast,
                            expand: true,
                            onPressed: _sendBroadcast,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      decoration: BoxDecoration(
                        color: LunarColors.recessed,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: LunarColors.border),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 15,
                              vertical: 12,
                            ),
                            decoration: BoxDecoration(
                              color: LunarColors.surface,
                              border: Border(
                                bottom: BorderSide(color: LunarColors.divider),
                              ),
                            ),
                            child: Row(
                              children: [
                                const Icon(
                                  CupertinoIcons.chevron_left_slash_chevron_right,
                                  size: 15,
                                  color: LunarColors.ice,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    'Consolă RCON',
                                    style: LunarTheme.display(
                                      size: 14.5,
                                      weight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                                Text(
                                  canConsole ? 'Admin' : 'Doar Admin',
                                  style: LunarTheme.mono(
                                    size: 10.5,
                                    color: LunarColors.textSubtle,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                if (_logs.isEmpty)
                                  Text(
                                    'Gata de execuție. Încearcă list, tps sau say Salut.',
                                    style: LunarTheme.mono(
                                      size: 11.5,
                                      color: LunarColors.textSubtle,
                                    ),
                                  )
                                else
                                  for (final entry in _logs) ...[
                                    Text(
                                      '[${entry.time}] > ${entry.command}',
                                      style: LunarTheme.mono(
                                        size: 11.5,
                                        color: LunarColors.iceLight,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Padding(
                                      padding: const EdgeInsets.only(
                                        left: 10,
                                        bottom: 10,
                                      ),
                                      child: Text(
                                        entry.output,
                                        style: LunarTheme.mono(
                                          size: 11.5,
                                          color: entry.ok
                                              ? LunarColors.textBody
                                              : LunarColors.danger,
                                          height: 1.35,
                                        ),
                                      ),
                                    ),
                                  ],
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 6,
                                  runSpacing: 6,
                                  children: ['list', 'tps', 'say Salut']
                                      .map(
                                        (cmd) => GestureDetector(
                                          onTap: canConsole
                                              ? () => _runCommand(cmd)
                                              : null,
                                          child: Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 9,
                                              vertical: 5,
                                            ),
                                            decoration: BoxDecoration(
                                              color: LunarColors.surface,
                                              borderRadius:
                                                  BorderRadius.circular(8),
                                              border: Border.all(
                                                color: LunarColors.border,
                                              ),
                                            ),
                                            child: Text(
                                              cmd,
                                              style: LunarTheme.mono(
                                                size: 11,
                                                color: canConsole
                                                    ? LunarColors.textMuted
                                                    : LunarColors.textSubtle,
                                              ),
                                            ),
                                          ),
                                        ),
                                      )
                                      .toList(growable: false),
                                ),
                                const SizedBox(height: 10),
                                Row(
                                  children: [
                                    Expanded(
                                      child: LunarInput(
                                        controller: _commandController,
                                        placeholder: canConsole
                                            ? 'Introdu comanda...'
                                            : 'Necesită rol Admin/Owner',
                                        useMono: true,
                                        backgroundColor: LunarColors.base,
                                        maxLength: 200,
                                        onSubmitted: (_) {
                                          if (canConsole) _runCommand();
                                        },
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    LunarButton(
                                      label: 'Execută',
                                      variant: LunarButtonVariant.secondary,
                                      loading: _runningCommand,
                                      height: 44,
                                      onPressed:
                                          canConsole ? () => _runCommand() : null,
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    LunarCard(
                      padding: const EdgeInsets.all(16),
                      radius: 16,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Text(
                                'Jucători (${players.length})',
                                style: LunarTheme.display(
                                  size: 15.5,
                                  weight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 11),
                          LunarInput(
                            controller: _playerSearchController,
                            placeholder: 'Filtrează după nume sau rol...',
                            prefixIcon: CupertinoIcons.search,
                            onChanged: (_) => setState(() {}),
                          ),
                          const SizedBox(height: 10),
                          if (players.isEmpty)
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 20),
                              child: Center(
                                child: Text(
                                  'Niciun jucător găsit.',
                                  style: LunarTheme.body(
                                    size: 12.5,
                                    color: LunarColors.textSubtle,
                                  ),
                                ),
                              ),
                            )
                          else
                            for (var i = 0; i < players.length; i++) ...[
                              if (i > 0)
                                Divider(height: 1, color: LunarColors.divider),
                              Padding(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 11),
                                child: Row(
                                  children: [
                                    PlayerAvatar(
                                      username: players[i].username,
                                      size: 32,
                                      radius: 8,
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            children: [
                                              Flexible(
                                                child: Text(
                                                  players[i].username,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: LunarTheme.body(
                                                    size: 13.5,
                                                    weight: FontWeight.w600,
                                                    color:
                                                        LunarColors.textPrimary,
                                                  ),
                                                ),
                                              ),
                                              const SizedBox(width: 6),
                                              Container(
                                                width: 6,
                                                height: 6,
                                                decoration: BoxDecoration(
                                                  color: players[i].online
                                                      ? LunarColors.online
                                                      : LunarColors.textSubtle,
                                                  shape: BoxShape.circle,
                                                ),
                                              ),
                                            ],
                                          ),
                                          const SizedBox(height: 1),
                                          Text(
                                            RoleStyle.of(players[i].role).label,
                                            style: LunarTheme.body(
                                              size: 11.5,
                                              color: LunarColors.textSubtle,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Text(
                                      formatNumber(players[i].coins),
                                      style: LunarTheme.mono(
                                        size: 12.5,
                                        weight: FontWeight.w600,
                                        color: LunarColors.textSecondary,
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
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return LunarCard(
      padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 14),
      radius: 15,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: LunarTheme.body(size: 12, color: LunarColors.textMuted),
          ),
          const SizedBox(height: 5),
          Text(
            value,
            style: LunarTheme.display(size: 24, weight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}
