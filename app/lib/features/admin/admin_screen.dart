import 'dart:async';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ws/live_ws_service.dart';
import '../../shared/widgets/ice_widgets.dart';

class _ConsoleLine {
  final String text;
  final Color color;
  final bool isMock;

  const _ConsoleLine({
    required this.text,
    required this.color,
    this.isMock = false,
  });
}

class AdminScreen extends ConsumerStatefulWidget {
  const AdminScreen({super.key});

  @override
  ConsumerState<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends ConsumerState<AdminScreen> {
  int _segment = 0; // 0 Overview, 1 Evenimente, 2 Tichete, 3 RCON
  bool _loading = true;
  bool _launching = false;
  String _ticketFilter = 'open';

  Map<String, dynamic>? _overview;
  List<Map<String, dynamic>> _tickets = [];
  final List<_ConsoleLine> _consoleLogs = [
    const _ConsoleLine(
      text: '[RCON] Consolă auditată conectată prin /ws/live.',
      color: IceColors.iceCyan,
    ),
  ];

  final _cmdCtrl = TextEditingController();
  final _consoleScrollCtrl = ScrollController();
  StreamSubscription<LiveWsFrame>? _wsSub;
  int _cmdSeq = 0;

  @override
  void initState() {
    super.initState();
    _loadCurrentTab();
    _wsSub = LiveWsService.instance.frames.listen(_handleWsFrame);
  }

  @override
  void dispose() {
    _wsSub?.cancel();
    _cmdCtrl.dispose();
    _consoleScrollCtrl.dispose();
    super.dispose();
  }

  void _handleWsFrame(LiveWsFrame frame) {
    if (!mounted) return;
    if (frame.type == 'console_out') {
      final cmd = frame.data['command']?.toString() ?? '';
      final output = frame.data['output']?.toString() ?? '';
      final isMock = frame.data['mock'] == true;
      setState(() {
        _consoleLogs.add(
          _ConsoleLine(
            text: '> $cmd\n$output',
            color: IceColors.xpGreen,
            isMock: isMock,
          ),
        );
      });
      _scrollConsole();
    } else if (frame.type == 'console_error') {
      final code = frame.data['code']?.toString() ?? 'ERROR';
      final msg = frame.data['message']?.toString() ?? 'Comandă respinsă.';
      setState(() {
        _consoleLogs.add(
          _ConsoleLine(
            text: '[$code] $msg',
            color: IceColors.crimson,
          ),
        );
      });
      _scrollConsole();
    }
  }

  void _scrollConsole() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_consoleScrollCtrl.hasClients) {
        _consoleScrollCtrl.animateTo(
          _consoleScrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _loadCurrentTab() async {
    if (_segment == 1 || _segment == 3) {
      setState(() => _loading = false);
      return;
    }
    setState(() => _loading = true);
    try {
      final dio = ApiClient.instance.dio;
      if (_segment == 0) {
        final res = await dio.get<Map<String, dynamic>>('/api/admin/overview');
        if (mounted) setState(() => _overview = res.data);
      } else if (_segment == 2) {
        final res = await dio.get<Map<String, dynamic>>(
          '/api/admin/tickets',
          queryParameters: {'status': _ticketFilter},
        );
        final list = (res.data?['tickets'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _tickets = list);
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _launchPresetEvent({
    required String type,
    required String title,
    required String description,
    required double multiplier,
    required int durationMinutes,
  }) async {
    if (_launching) return;
    setState(() => _launching = true);
    try {
      await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/admin/events/launch',
        data: {
          'type': type,
          'title': title,
          'description': description,
          'multiplier': multiplier,
          'durationMinutes': durationMinutes,
        },
      );
      if (mounted) {
        showIceToast(context, 'Evenimentul "$title" a fost lansat LIVE!');
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _launching = false);
    }
  }

  Future<void> _resolveTicket(String ticketId, String status) async {
    final noteCtrl = TextEditingController();
    final confirm = await showMcDialog<bool>(
      context: context,
      title: status == 'resolved' ? 'Aprobă Tichet' : 'Respinge Tichet',
      accent: status == 'resolved' ? IceColors.xpGreen : IceColors.crimson,
      content: CupertinoTextField(
        controller: noteCtrl,
        placeholder: 'Notă rezoluție (opțional)',
        placeholderStyle: bodyStyle(color: IceColors.textMuted, fontSize: 12),
        style: bodyStyle(color: IceColors.textPrimary),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
        decoration: mcFieldDecoration(),
      ),
      actions: [
        RpgGoldButton.iron(
          label: 'Anulează',
          compact: true,
          onPressed: () => Navigator.of(context).pop(false),
        ),
        status == 'resolved'
            ? RpgGoldButton.emerald(
                label: 'Confirmă',
                compact: true,
                onPressed: () => Navigator.of(context).pop(true),
              )
            : RpgGoldButton.crimson(
                label: 'Respinge',
                compact: true,
                onPressed: () => Navigator.of(context).pop(true),
              ),
      ],
    );
    final note = noteCtrl.text.trim();
    noteCtrl.dispose();

    if (confirm != true) return;
    try {
      await ApiClient.instance.dio.patch<Map<String, dynamic>>(
        '/api/admin/tickets/$ticketId',
        data: {
          'status': status,
          if (note.isNotEmpty) 'resolutionNote': note,
        },
      );
      if (mounted) {
        showIceToast(context, 'Tichet actualizat ($status).');
        await _loadCurrentTab();
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    }
  }

  void _sendRconCommand([String? preset]) {
    final cmd = (preset ?? _cmdCtrl.text).trim();
    if (cmd.isEmpty) return;
    if (preset == null) _cmdCtrl.clear();

    _cmdSeq += 1;
    final commandId = 'ios_${DateTime.now().millisecondsSinceEpoch}_$_cmdSeq';
    final sent = LiveWsService.instance.sendConsoleCommand(
      commandId: commandId,
      command: cmd,
    );

    if (!sent) {
      setState(() {
        _consoleLogs.add(
          const _ConsoleLine(
            text: '[WS] Socket deconectat. Se încearcă reconectarea...',
            color: IceColors.crimson,
          ),
        );
      });
      LiveWsService.instance.reconnectWithCurrentToken();
    }
    _scrollConsole();
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    final isAdmin = user?.isAdmin == true;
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
                          'BASTIONUL ADMIN',
                          style: headingStyle(
                            fontSize: 15.5,
                            color: IceColors.goldLight,
                            letterSpacing: 0.6,
                          ),
                        ),
                      ),
                      if (user != null)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 3,
                          ),
                          decoration: mcFieldDecoration(
                            accent: roleColor(user.role),
                          ),
                          child: Text(
                            roleLabel(user.role),
                            style: pixelStyle(
                              fontSize: 7.5,
                              color: roleColor(user.role),
                              letterSpacing: 0.4,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const RpgDivider(verticalPadding: 8),
                  RpgSegmentedBar(
                    labels: const ['KPI', 'Evenimente', 'Tichete', 'RCON'],
                    selectedIndex: _segment,
                    activeAccent: IceColors.crimson,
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
              child: _segment == 3
                  ? _buildRconView(isAdmin)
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
                          sliver: _buildSliver(isAdmin),
                        ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSliver(bool isAdmin) {
    if (_loading) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: Center(
          child: CupertinoActivityIndicator(color: IceColors.gold),
        ),
      );
    }
    if (_segment == 0) return _buildOverviewSliver();
    if (_segment == 1) return _buildLauncherSliver(isAdmin);
    return _buildTicketsSliver();
  }

  Widget _buildOverviewSliver() {
    final o = _overview;
    if (o == null) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: Icons.admin_panel_settings_rounded,
          title: 'Date Indisponibile',
          message: 'Trage în jos pentru a reîncărca telemetria serverului.',
        ),
      );
    }

    final econ = o['economyCirculation'] as Map? ?? const {};
    final totalPurse = (econ['totalPurse'] as num?)?.toInt() ?? 0;
    final totalBank = (econ['totalBank'] as num?)?.toInt() ?? 0;
    final volume24h = (econ['volume24h'] as num?)?.toInt() ?? 0;
    final rconStatus = o['rconStatus']?.toString() ?? 'mock';
    final uptime = (o['serverUptimeSec'] as num?)?.toInt() ?? 0;

    return SliverList(
      delegate: SliverChildListDelegate([
        Row(
          children: [
            Expanded(
              child: IceStatTile(
                label: 'Online Web/iOS',
                value: '${o['onlineWebUsers'] ?? 0}',
                icon: CupertinoIcons.person_2_fill,
                accent: IceColors.xpGreen,
                footnote: 'Total: ${o['totalUsers'] ?? 0} conturi',
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: IceStatTile(
                label: 'Linked MC',
                value: '${o['linkedMcUsers'] ?? 0}',
                icon: CupertinoIcons.link,
                accent: IceColors.iceCyan,
                footnote: 'Uptime: ${formatDurationShort(uptime)}',
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: IceStatTile(
                label: 'Tichete Deschise',
                value: '${o['openTickets'] ?? 0}',
                icon: CupertinoIcons.tray_full_fill,
                accent: IceColors.crimson,
                footnote: 'Războaie active: ${o['activeWars'] ?? 0}',
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: IceStatTile(
                label: 'Licitații Active',
                value: '${o['activeAuctions'] ?? 0}',
                icon: Icons.gavel_rounded,
                accent: IceColors.gold,
                footnote: 'RCON: ${rconStatus.toUpperCase()}',
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        IceCard(
          borderColor: IceColors.gold,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'CIRCULAȚIE ECONOMICĂ',
                style: headingStyle(
                  fontSize: 12,
                  color: IceColors.goldLight,
                ),
              ),
              const RpgDivider(verticalPadding: 8),
              _kvRow('Total Portofele', '${formatGlaci(totalPurse)} Glaci'),
              _kvRow('Total Bănci', '${formatGlaci(totalBank)} Glaci'),
              _kvRow('Volum 24h', '${formatGlaci(volume24h)} Glaci'),
            ],
          ),
        ),
      ]),
    );
  }

  Widget _buildLauncherSliver(bool isAdmin) {
    if (!isAdmin) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: CupertinoIcons.lock_shield_fill,
          title: 'Acces Restricționat',
          message: 'Lansarea evenimentelor necesită rol minim ADMIN.',
        ),
      );
    }

    const presets = [
      (
        'blizzard_surge',
        'Furtună Boreală 2x',
        'Extractoarele și recompensele de îngheț primesc boost 2x timp de 60 minute.',
        2.0,
        60,
        IceColors.iceCyan,
        Icons.ac_unit_rounded,
      ),
      (
        'double_xp',
        'Aurora Double XP',
        'XP dublu la vânătoare și activități RPG timp de 90 minute.',
        2.0,
        90,
        IceColors.xpGreen,
        Icons.auto_awesome_rounded,
      ),
      (
        'frost_boss',
        'Boss Glacial',
        'Boss mondial activ în Arena Nordului cu loot Mitic 2.5x.',
        2.5,
        45,
        IceColors.mythic,
        CupertinoIcons.flame_fill,
      ),
      (
        'market_frenzy',
        'Frenezia Pieței',
        'Volatilitate și lichiditate sporită pe Piața de Gheață 1.5x.',
        1.5,
        60,
        IceColors.gold,
        Icons.trending_up_rounded,
      ),
      (
        'blood_moon',
        'Luna Sângerie 3x',
        'Pericol extrem! Recompense 3x pentru vânătorii curajoși.',
        3.0,
        30,
        IceColors.crimson,
        Icons.dark_mode_rounded,
      ),
    ];

    return SliverList(
      delegate: SliverChildListDelegate([
        const IceSectionHeader(
          title: '1-Tap Event Launcher',
          subtitle: 'Notifică instant toți jucătorii prin /ws/live',
        ),
        ...presets.map((p) {
          final (type, title, desc, mult, mins, color, icon) = p;
          return IceCard(
            margin: const EdgeInsets.only(bottom: 9),
            borderColor: color,
            padding: const EdgeInsets.all(11),
            child: Row(
              children: [
                McSlot(
                  size: 42,
                  accentColor: color,
                  showRarityBar: true,
                  padding: EdgeInsets.zero,
                  child: Icon(icon, color: color, size: 19),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: headingStyle(fontSize: 11, color: color),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        desc,
                        style: bodyStyle(
                          color: IceColors.textMuted,
                          fontSize: 11,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '${mult}x • $mins minute',
                        style: monoStyle(fontSize: 10.5, color: IceColors.iceCyan),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                RpgGoldButton(
                  label: 'Lansează',
                  compact: true,
                  height: 35,
                  loading: _launching,
                  onPressed: _launching
                      ? null
                      : () => _launchPresetEvent(
                            type: type,
                            title: title,
                            description: desc,
                            multiplier: mult,
                            durationMinutes: mins,
                          ),
                ),
              ],
            ),
          );
        }),
      ]),
    );
  }

  Widget _buildTicketsSliver() {
    const statuses = ['open', 'in_progress', 'resolved', 'dismissed'];
    return SliverList(
      delegate: SliverChildListDelegate([
        SizedBox(
          height: 32,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: statuses.length,
            separatorBuilder: (_, __) => const SizedBox(width: 6),
            itemBuilder: (_, idx) {
              final st = statuses[idx];
              return RpgChip(
                label: st.toUpperCase(),
                selected: _ticketFilter == st,
                activeColor: IceColors.goldLight,
                mono: true,
                onTap: () {
                  setState(() => _ticketFilter = st);
                  _loadCurrentTab();
                },
              );
            },
          ),
        ),
        const SizedBox(height: 10),
        if (_tickets.isEmpty)
          const IceEmptyState(
            icon: CupertinoIcons.checkmark_shield_fill,
            title: 'Inbox Curat',
            message: 'Niciun tichet în categoria selectată.',
          )
        else
          ..._tickets.map((t) {
            final id = t['id']?.toString() ?? '';
            final status = t['status']?.toString() ?? 'open';
            final canAct = status == 'open' || status == 'in_progress';

            return IceCard(
              margin: const EdgeInsets.only(bottom: 10),
              borderColor: canAct ? IceColors.gold : IceColors.bevelLight,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          t['subject']?.toString() ?? '',
                          style: headingStyle(
                            fontSize: 11.5,
                            color: IceColors.goldLight,
                          ),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: mcFieldDecoration(accent: IceColors.iceCyan),
                        child: Text(
                          (t['category']?.toString() ?? '').toUpperCase(),
                          style: monoStyle(fontSize: 9, color: IceColors.iceCyan),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Raportor: ${t['reporterUsername']}${t['targetUsername'] != null ? ' → ${t['targetUsername']}' : ''}',
                    style: bodyStyle(
                      color: IceColors.textMuted,
                      fontSize: 11,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    t['description']?.toString() ?? '',
                    style: bodyStyle(
                      color: IceColors.textSecondary,
                      fontSize: 12,
                    ),
                  ),
                  if (canAct) ...[
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: RpgGoldButton.emerald(
                            label: 'Aprobă / Rezolvă',
                            compact: true,
                            height: 36,
                            onPressed: () => _resolveTicket(id, 'resolved'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: RpgGoldButton.crimson(
                            label: 'Respinge',
                            compact: true,
                            height: 36,
                            onPressed: () => _resolveTicket(id, 'dismissed'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            );
          }),
      ]),
    );
  }

  /// Authentic Minecraft Command Block RCON Terminal.
  Widget _buildRconView(bool isAdmin) {
    if (!isAdmin) {
      return const IceEmptyState(
        icon: CupertinoIcons.lock_shield_fill,
        title: 'RCON Restricționat',
        message: 'Consola RCON live necesită rol minim ADMIN.',
      );
    }

    const quickCmds = ['list', 'tps', 'save-all', 'whitelist list'];
    final composerBottom = MediaQuery.of(context).padding.bottom + 106;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: SizedBox(
            height: 32,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: quickCmds.length,
              separatorBuilder: (_, __) => const SizedBox(width: 6),
              itemBuilder: (_, idx) {
                final c = quickCmds[idx];
                return RpgChip(
                  label: '/$c',
                  selected: false,
                  mono: true,
                  activeColor: IceColors.iceCyan,
                  onTap: () => _sendRconCommand(c),
                );
              },
            ),
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: IceCard(
            margin: const EdgeInsets.symmetric(horizontal: 14),
            padding: const EdgeInsets.all(10),
            surfaceColor: IceColors.bevelDark,
            borderColor: IceColors.xpGreen,
            showRivets: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(width: 6, height: 6, color: IceColors.xpGreen),
                    const SizedBox(width: 6),
                    Text(
                      'COMMAND BLOCK • CONSOLĂ RCON',
                      style: pixelStyle(
                        fontSize: 7.5,
                        color: IceColors.xpGreen,
                      ),
                    ),
                  ],
                ),
                const RpgDivider(verticalPadding: 6),
                Expanded(
                  child: ListView.builder(
                    controller: _consoleScrollCtrl,
                    itemCount: _consoleLogs.length,
                    itemBuilder: (_, idx) {
                      final line = _consoleLogs[idx];
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 7),
                        child: Text(
                          '${line.isMock ? '[MOCK] ' : ''}${line.text}',
                          style: monoStyle(fontSize: 11.5, color: line.color),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(14, 10, 14, composerBottom),
          child: Row(
            children: [
              Expanded(
                child: CupertinoTextField(
                  controller: _cmdCtrl,
                  autocorrect: false,
                  placeholder: 'Comandă RCON (ex: say Salut Nord!)',
                  placeholderStyle: bodyStyle(
                    color: IceColors.textMuted,
                    fontSize: 12,
                  ),
                  style: monoStyle(fontSize: 12.5, color: IceColors.goldLight),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 11,
                    vertical: 10,
                  ),
                  decoration: mcFieldDecoration(accent: IceColors.xpGreen),
                  onSubmitted: (_) => _sendRconCommand(),
                ),
              ),
              const SizedBox(width: 8),
              RpgGoldButton.emerald(
                label: 'Exec',
                compact: true,
                height: 39,
                onPressed: _sendRconCommand,
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _kvRow(String k, String v) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 7),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            k,
            style: bodyStyle(color: IceColors.textMuted, fontSize: 12),
          ),
          Text(
            v,
            style: monoStyle(fontSize: 12, color: IceColors.goldLight),
          ),
        ],
      ),
    );
  }
}
