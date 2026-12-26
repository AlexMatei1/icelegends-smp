import 'dart:async';
import 'dart:convert';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../../core/api/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class AdminScreen extends ConsumerStatefulWidget {
  const AdminScreen({super.key});

  @override
  ConsumerState<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends ConsumerState<AdminScreen> {
  final _cmdCtrl = TextEditingController();
  final List<String> _lines = ['[Admin Command Center] Conectat la /ws/live'];
  WebSocketChannel? _ws;
  StreamSubscription? _sub;
  bool _connected = false;

  @override
  void initState() {
    super.initState();
    _connectWs();
  }

  Future<void> _connectWs() async {
    final token = await api.getToken();
    if (token == null || !mounted) return;
    try {
      _ws = WebSocketChannel.connect(Uri.parse('$kWsBaseUrl/ws/live?token=${Uri.encodeQueryComponent(token)}'));
      if (mounted) setState(() => _connected = true);
      _sub = _ws!.stream.listen(
        (raw) {
          if (!mounted) return;
          try {
            final obj = jsonDecode(raw.toString()) as Map<String, dynamic>;
            if (obj['type'] == 'console_out' || obj['type'] == 'console_error') {
              setState(() {
                _lines.add(obj['text']?.toString() ?? '');
                if (_lines.length > 200) _lines.removeRange(0, _lines.length - 200);
              });
            }
          } catch (_) {}
        },
        onDone: () { if (mounted) setState(() => _connected = false); },
        onError: (_) { if (mounted) setState(() => _connected = false); },
      );
    } catch (_) {
      if (mounted) setState(() => _connected = false);
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    _ws?.sink.close();
    _cmdCtrl.dispose();
    super.dispose();
  }

  Future<void> _launchEvent(String preset) async {
    try {
      final r = await api.dio.post('/api/admin/events/launch', data: {'preset': preset});
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Eveniment lansat: ${r.data['title']}!')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractApiError(e)), backgroundColor: AppColors.red),
        );
      }
    }
  }

  void _sendCmd() {
    final cmd = _cmdCtrl.text.trim();
    if (cmd.isEmpty || _ws == null) return;
    _ws!.sink.add(jsonEncode({'type': 'console_cmd', 'cmd': cmd}));
    _cmdCtrl.clear();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('ADMIN COMMAND CENTER')),
      body: IceBackground(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            IceCard(
              borderColor: AppColors.gold,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('LANSATOR EVENIMENTE (1-TAP)', style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.gold)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      ActionChip(label: const Text('⛏️ Febra Mineritului'), onPressed: () => _launchEvent('mining_fiesta')),
                      ActionChip(label: const Text('✨ 2× XP Elemente'), onPressed: () => _launchEvent('double_xp')),
                      ActionChip(label: const Text('🌌 Noaptea Polară'), onPressed: () => _launchEvent('polar_auction')),
                      ActionChip(label: const Text('👹 Colosul Polar'), onPressed: () => _launchEvent('world_boss')),
                      ActionChip(label: const Text('🧳 Negustor'), onPressed: () => _launchEvent('wandering_merchant')),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            IceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(CupertinoIcons.circle_fill, size: 10, color: _connected ? AppColors.green : AppColors.red),
                      const SizedBox(width: 8),
                      Text('CONSOLĂ RCON LIVE (AUDITATĂ)', style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.ice)),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Container(
                    height: 200,
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(10)),
                    child: ListView.builder(
                      itemCount: _lines.length,
                      itemBuilder: (_, i) => Text(_lines[i], style: const TextStyle(fontFamily: 'Courier', fontSize: 11, color: AppColors.green)),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: _cmdCtrl, decoration: const InputDecoration(hintText: 'ex: list, tps...', isDense: true))),
                      const SizedBox(width: 8),
                      CupertinoButton(
                        color: AppColors.ice,
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        onPressed: _sendCmd,
                        child: const Text('Run', style: TextStyle(color: AppColors.bg, fontWeight: FontWeight.w800)),
                      ),
                    ],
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
