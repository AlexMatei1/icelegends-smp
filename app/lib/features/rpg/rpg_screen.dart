import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class RpgScreen extends ConsumerStatefulWidget {
  const RpgScreen({super.key});

  @override
  ConsumerState<RpgScreen> createState() => _RpgScreenState();
}

class _RpgScreenState extends ConsumerState<RpgScreen> {
  bool _loading = true;
  List<Map<String, dynamic>> _extractors = [];
  List<Map<String, dynamic>> _archons = [];
  List<Map<String, dynamic>> _events = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await Future.wait([
        api.dio.get('/api/extractors'),
        api.dio.get('/api/archon'),
        api.dio.get('/api/events'),
      ]);
      if (!mounted) return;
      setState(() {
        _extractors = ((res[0].data['extractors'] as List?) ?? []).cast<Map<String, dynamic>>();
        _archons = ((res[1].data['candidates'] as List?) ?? []).cast<Map<String, dynamic>>();
        _events = ((res[2].data['events'] as List?) ?? []).cast<Map<String, dynamic>>();
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _snack(String msg, {bool isErr = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(msg), backgroundColor: isErr ? AppColors.red : AppColors.surfaceAlt),
    );
  }

  Future<void> _extAction(int id, String action, {bool sellInstant = false}) async {
    try {
      await api.dio.post('/api/extractors/$id/$action', data: {'sellInstant': sellInstant});
      _snack('Acțiune extractor finalizată!');
      await _load();
      await ref.read(authProvider.notifier).refresh();
    } catch (e) {
      _snack(extractApiError(e), isErr: true);
    }
  }

  Future<void> _vote(String id) async {
    try {
      final r = await api.dio.post('/api/archon/vote', data: {'candidateId': id});
      _snack(r.data['message']?.toString() ?? 'Vot înregistrat pentru ${r.data['votedFor']}!');
      await _load();
    } catch (e) {
      _snack(extractApiError(e), isErr: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('RPG & ARHONTE')),
      body: IceBackground(
        child: _loading
            ? const Center(child: CupertinoActivityIndicator(color: AppColors.ice))
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Text('EXTRACTOARE ELEMENTALE', style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted)),
                    const SizedBox(height: 8),
                    ..._extractors.map((e) => Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: IceCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('Tier ${e['tier']} · ${e['resource_name']}', style: GoogleFonts.exo2(fontSize: 16, fontWeight: FontWeight.w700)),
                                Text('Stoc: ${e['stored']} / ${e['maxStorage']}', style: const TextStyle(fontSize: 12, color: AppColors.ice)),
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 8,
                                  children: [
                                    ActionChip(label: const Text('Colectează'), onPressed: () => _extAction(e['id'] as int, 'collect')),
                                    ActionChip(label: const Text('Vinde Instant'), onPressed: () => _extAction(e['id'] as int, 'collect', sellInstant: true)),
                                    ActionChip(label: const Text('Esență (300c)'), onPressed: () => _extAction(e['id'] as int, 'refuel')),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        )),
                    const SizedBox(height: 12),
                    Text('CONSILIUL DE GHEAȚĂ — ARHONTE', style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted)),
                    const SizedBox(height: 8),
                    ..._archons.map((a) {
                      final perks = ((a['perks'] as List?) ?? []).cast<String>();
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: IceCard(
                          borderColor: a['isActive'] == true ? AppColors.gold : AppColors.ice,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(a['name'].toString(), style: GoogleFonts.exo2(fontSize: 16, fontWeight: FontWeight.w800)),
                                  Text('${a['votes']} voturi', style: const TextStyle(color: AppColors.gold, fontWeight: FontWeight.w700, fontSize: 12)),
                                ],
                              ),
                              const SizedBox(height: 6),
                              ...perks.map((p) => Text('• $p', style: const TextStyle(fontSize: 12, color: AppColors.textMuted))),
                              const SizedBox(height: 10),
                              SizedBox(
                                width: double.infinity,
                                child: CupertinoButton(
                                  color: AppColors.ice,
                                  padding: const EdgeInsets.symmetric(vertical: 8),
                                  onPressed: () => _vote(a['id'].toString()),
                                  child: const Text('Votează', style: TextStyle(color: AppColors.bg, fontWeight: FontWeight.w800, fontSize: 13)),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    }),
                    const SizedBox(height: 12),
                    Text('CALENDAR SEZON', style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted)),
                    const SizedBox(height: 8),
                    ..._events.map((ev) => Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: IceCard(
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(ev['title'].toString(), style: GoogleFonts.exo2(fontWeight: FontWeight.w700)),
                                      Text(ev['description'].toString(), style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                                    ],
                                  ),
                                ),
                                Text('RSVP ${ev['rsvp_count']}', style: const TextStyle(color: AppColors.ice, fontSize: 12, fontWeight: FontWeight.w700)),
                              ],
                            ),
                          ),
                        )),
                  ],
                ),
              ),
      ),
    );
  }
}
