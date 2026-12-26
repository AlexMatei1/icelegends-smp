import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class MarketScreen extends ConsumerStatefulWidget {
  const MarketScreen({super.key});

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen> {
  int _segment = 0; // 0=Piață, 1=Licitații, 2=Bancă, 3=Seif
  bool _loading = true;
  List<Map<String, dynamic>> _items = [];
  List<Map<String, dynamic>> _auctions = [];
  List<Map<String, dynamic>> _vault = [];
  Map<String, dynamic>? _bank;
  final _bankCtrl = TextEditingController(text: '250');

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _bankCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final results = await Future.wait([
        api.dio.get('/api/exchange'),
        api.dio.get('/api/auctions'),
        api.dio.get('/api/bank'),
        api.dio.get('/api/vault'),
      ]);
      if (!mounted) return;
      setState(() {
        _items = ((results[0].data['items'] as List?) ?? []).cast<Map<String, dynamic>>();
        _auctions = ((results[1].data['auctions'] as List?) ?? []).cast<Map<String, dynamic>>();
        _bank = results[2].data as Map<String, dynamic>;
        _vault = ((results[3].data['items'] as List?) ?? []).cast<Map<String, dynamic>>();
        _loading = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() => _loading = false);
        _snack(extractApiError(e), isErr: true);
      }
    }
  }

  void _snack(String msg, {bool isErr = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(msg), backgroundColor: isErr ? AppColors.red : AppColors.surfaceAlt),
    );
  }

  Future<void> _instantBuy(String itemId) async {
    try {
      final r = await api.dio.post('/api/exchange/instant-buy', data: {'itemId': itemId, 'quantity': 1});
      _snack('Cumpărat pentru ${r.data['totalCost']} coins! Trimis în Seiful /claim.');
      await _load();
      await ref.read(authProvider.notifier).refresh();
    } catch (e) {
      _snack(extractApiError(e), isErr: true);
    }
  }

  Future<void> _bidAuction(Map<String, dynamic> auc) async {
    final cur = (auc['current_bid'] as num).toInt();
    final isBin = auc['mode'] == 'bin';
    final amt = isBin ? cur : (cur * 1.1).ceil();
    try {
      await api.dio.post('/api/auctions/${auc['id']}/bid', data: {'amount': amt});
      _snack(isBin ? 'Cumpărat!' : 'Ofertă plasată: $amt coins!');
      await _load();
      await ref.read(authProvider.notifier).refresh();
    } catch (e) {
      _snack(extractApiError(e), isErr: true);
    }
  }

  Future<void> _bankOp(String op) async {
    try {
      final amt = int.tryParse(_bankCtrl.text) ?? 0;
      await api.dio.post('/api/bank/$op', data: op == 'upgrade' ? {} : {'amount': amt});
      _snack('Operațiune bancară reușită!');
      await _load();
      await ref.read(authProvider.notifier).refresh();
    } catch (e) {
      _snack(extractApiError(e), isErr: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('PIAȚĂ & BANCĂ')),
      body: IceBackground(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: CupertinoSlidingSegmentedControl<int>(
                groupValue: _segment,
                backgroundColor: AppColors.surface,
                thumbColor: AppColors.ice,
                children: {
                  0: _segLabel('Piață', _segment == 0),
                  1: _segLabel('Licitații', _segment == 1),
                  2: _segLabel('Bancă', _segment == 2),
                  3: _segLabel('Seif (${_vault.length})', _segment == 3),
                },
                onValueChanged: (v) => setState(() => _segment = v ?? 0),
              ),
            ),
            Expanded(
              child: _loading
                  ? const Center(child: CupertinoActivityIndicator(color: AppColors.ice))
                  : RefreshIndicator(onRefresh: _load, child: _buildBody()),
            ),
          ],
        ),
      ),
    );
  }

  Widget _segLabel(String t, bool active) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Text(t, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: active ? AppColors.bg : AppColors.textMuted)),
      );

  Widget _buildBody() {
    if (_segment == 0) {
      return ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: _items.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, i) {
          final it = _items[i];
          return IceCard(
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      RarityBadge(rarity: it['rarity']?.toString() ?? 'COMMON'),
                      const SizedBox(height: 6),
                      Text(it['name']?.toString() ?? '', style: GoogleFonts.exo2(fontSize: 16, fontWeight: FontWeight.w700)),
                      Text('Buy: ${it['buy_price']}c · Sell: ${it['sell_price']}c',
                          style: const TextStyle(fontSize: 12, color: AppColors.gold)),
                    ],
                  ),
                ),
                CupertinoButton(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                  color: AppColors.ice,
                  borderRadius: BorderRadius.circular(10),
                  onPressed: () => _instantBuy(it['id'].toString()),
                  child: const Text('Cumpără 1×', style: TextStyle(color: AppColors.bg, fontSize: 12, fontWeight: FontWeight.w800)),
                ),
              ],
            ),
          );
        },
      );
    }

    if (_segment == 1) {
      return ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: _auctions.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (_, i) {
          final a = _auctions[i];
          final isPolar = a['mode'] == 'polar_night';
          return IceCard(
            borderColor: isPolar ? AppColors.mythic : AppColors.ice,
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      RarityBadge(rarity: a['rarity']?.toString() ?? 'RARE'),
                      const SizedBox(height: 6),
                      Text('${a['quantity']}× ${a['item_name']}', style: GoogleFonts.exo2(fontSize: 16, fontWeight: FontWeight.w700)),
                      Text('${a['current_bid']} coins · ${a['seller_name']}', style: const TextStyle(fontSize: 12, color: AppColors.gold)),
                    ],
                  ),
                ),
                CupertinoButton(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                  color: isPolar ? AppColors.mythic : AppColors.ice,
                  borderRadius: BorderRadius.circular(10),
                  onPressed: () => _bidAuction(a),
                  child: Text(a['mode'] == 'bin' ? 'Cumpără' : 'Licitează',
                      style: const TextStyle(color: AppColors.bg, fontSize: 12, fontWeight: FontWeight.w800)),
                ),
              ],
            ),
          );
        },
      );
    }

    if (_segment == 2 && _bank != null) {
      final tier = _bank!['tier'] as Map<String, dynamic>;
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          IceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('BANCA NORDULUI — ${tier['name']}', style: const TextStyle(fontSize: 11, color: AppColors.ice, fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                Text('${_bank!['bankBalance']} / ${tier['maxBalance']} coins',
                    style: GoogleFonts.exo2(fontSize: 24, fontWeight: FontWeight.w800, color: AppColors.gold)),
                const SizedBox(height: 14),
                TextField(controller: _bankCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Sumă coins')),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: CupertinoButton(
                        color: AppColors.ice,
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        onPressed: () => _bankOp('deposit'),
                        child: const Text('Depune', style: TextStyle(color: AppColors.bg, fontWeight: FontWeight.w800)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: CupertinoButton(
                        color: AppColors.surfaceAlt,
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        onPressed: () => _bankOp('withdraw'),
                        child: const Text('Retrage', style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.w700)),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      );
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_vault.isEmpty)
          const IceCard(child: Text('Seiful tău /claim este gol.', style: TextStyle(color: AppColors.textMuted)))
        else
          ..._vault.map((v) => Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: IceCard(
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          RarityBadge(rarity: v['rarity']?.toString() ?? 'COMMON'),
                          const SizedBox(height: 4),
                          Text('${v['quantity']}× ${v['item_name']}', style: GoogleFonts.exo2(fontWeight: FontWeight.w700)),
                          Text('Sursă: ${v['source']}', style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                        ],
                      ),
                      const Text('/claim', style: TextStyle(color: AppColors.ice, fontWeight: FontWeight.w800)),
                    ],
                  ),
                ),
              )),
      ],
    );
  }
}
