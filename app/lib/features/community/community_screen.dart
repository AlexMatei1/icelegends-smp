import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/api/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class CommunityScreen extends ConsumerStatefulWidget {
  const CommunityScreen({super.key});

  @override
  ConsumerState<CommunityScreen> createState() => _CommunityScreenState();
}

class _CommunityScreenState extends ConsumerState<CommunityScreen> {
  final _msgCtrl = TextEditingController();
  List<Map<String, dynamic>> _messages = [];
  List<Map<String, dynamic>> _leaders = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _msgCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final res = await Future.wait([
        api.dio.get('/api/chat'),
        api.dio.get('/api/leaderboard'),
      ]);
      if (!mounted) return;
      setState(() {
        _messages = ((res[0].data['messages'] as List?) ?? []).cast<Map<String, dynamic>>();
        _leaders = ((res[1].data['leaderboard'] as List?) ?? []).cast<Map<String, dynamic>>();
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _send() async {
    final text = _msgCtrl.text.trim();
    if (text.isEmpty) return;
    _msgCtrl.clear();
    try {
      await api.dio.post('/api/chat', data: {'message': text, 'source': 'ios'});
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractApiError(e)), backgroundColor: AppColors.red),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('CHAT LIVE & TOP')),
      body: IceBackground(
        child: _loading
            ? const Center(child: CupertinoActivityIndicator(color: AppColors.ice))
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  IceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('CHAT LIVE [iPhone] ↔ MINECRAFT', style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.ice)),
                        const SizedBox(height: 10),
                        SizedBox(
                          height: 180,
                          child: _messages.isEmpty
                              ? const Center(child: Text('Trimite primul mesaj către server!', style: TextStyle(color: AppColors.textMuted, fontSize: 12)))
                              : ListView.builder(
                                  itemCount: _messages.length,
                                  itemBuilder: (_, i) {
                                    final m = _messages[i];
                                    return Padding(
                                      padding: const EdgeInsets.only(bottom: 6),
                                      child: RichText(
                                        text: TextSpan(
                                          style: const TextStyle(fontSize: 12, color: AppColors.textPrimary),
                                          children: [
                                            TextSpan(text: '[${(m['source'] ?? 'web').toString().toUpperCase()}] ', style: const TextStyle(color: AppColors.ice, fontWeight: FontWeight.w700)),
                                            TextSpan(text: '${m['sender_name']}: ', style: const TextStyle(fontWeight: FontWeight.w800)),
                                            TextSpan(text: m['message']?.toString() ?? '', style: const TextStyle(color: AppColors.textMuted)),
                                          ],
                                        ),
                                      ),
                                    );
                                  },
                                ),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(child: TextField(controller: _msgCtrl, decoration: const InputDecoration(hintText: 'Scrie pe chat...', isDense: true))),
                            const SizedBox(width: 8),
                            CupertinoButton(
                              color: AppColors.ice,
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                              onPressed: _send,
                              child: const Icon(CupertinoIcons.paperplane_fill, color: AppColors.bg, size: 18),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text('TOP AVERE (NETWORTH)', style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted)),
                  const SizedBox(height: 8),
                  ..._leaders.asMap().entries.map((e) {
                    final l = e.value;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: IceCard(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        child: Row(
                          children: [
                            Text('#${e.key + 1}', style: GoogleFonts.exo2(color: AppColors.ice, fontWeight: FontWeight.w800)),
                            const SizedBox(width: 12),
                            Expanded(child: Text(l['username'].toString(), style: const TextStyle(fontWeight: FontWeight.w700))),
                            Text('${l['total_wealth']} c', style: const TextStyle(color: AppColors.gold, fontWeight: FontWeight.w800)),
                          ],
                        ),
                      ),
                    );
                  }),
                ],
              ),
      ),
    );
  }
}
