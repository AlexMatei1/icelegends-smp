import 'dart:async';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ws/live_ws_service.dart';
import '../../shared/widgets/ice_widgets.dart';

class MarketScreen extends ConsumerStatefulWidget {
  const MarketScreen({super.key});

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen> {
  int _segment = 0; // 0 Piață, 1 Licitații, 2 Bancă, 3 Seif
  bool _loading = true;
  String _selectedCategory = 'all';

  List<Map<String, dynamic>> _exchangeItems = [];
  final Map<String, List<double>> _priceHistories = {};
  List<Map<String, dynamic>> _auctions = [];
  Map<String, dynamic>? _bank;
  List<Map<String, dynamic>> _vaultItems = [];
  int _vaultReadyCount = 0;

  final _bankAmountCtrl = TextEditingController(text: '1000');
  StreamSubscription<LiveWsFrame>? _wsSub;

  @override
  void initState() {
    super.initState();
    _loadCurrentTab();
    _wsSub = LiveWsService.instance.frames.listen(_handleWsFrame);
  }

  @override
  void dispose() {
    _wsSub?.cancel();
    _bankAmountCtrl.dispose();
    super.dispose();
  }

  void _handleWsFrame(LiveWsFrame frame) {
    if (!mounted) return;
    if (frame.type == 'exchange_tick') {
      final updates = frame.data['items'];
      if (updates is List && _exchangeItems.isNotEmpty) {
        final byId = <String, Map<String, dynamic>>{};
        for (final u in updates.whereType<Map>()) {
          final m = Map<String, dynamic>.from(u);
          final id = m['itemId']?.toString();
          if (id != null) byId[id] = m;
        }
        setState(() {
          for (int i = 0; i < _exchangeItems.length; i++) {
            final item = _exchangeItems[i];
            final id = item['itemId']?.toString();
            final tick = id != null ? byId[id] : null;
            if (tick != null) {
              final nextBuy = (tick['buyPrice'] as num?)?.toInt() ??
                  (item['buyPrice'] as num?)?.toInt() ??
                  0;
              _exchangeItems[i] = {
                ...item,
                'buyPrice': nextBuy,
                'sellPrice': tick['sellPrice'] ?? item['sellPrice'],
                'change24hPct': tick['change24hPct'] ?? item['change24hPct'],
                'volume24h': tick['volume24h'] ?? item['volume24h'],
              };
              final hist = _priceHistories[id];
              if (hist != null && hist.isNotEmpty) {
                final nextHist = [...hist, nextBuy.toDouble()];
                if (nextHist.length > 32) nextHist.removeAt(0);
                _priceHistories[id!] = nextHist;
              }
            }
          }
        });
      }
    } else if (frame.type == 'auction_bid') {
      final auctionId = frame.data['auctionId']?.toString();
      if (auctionId == null) return;
      setState(() {
        for (int i = 0; i < _auctions.length; i++) {
          if (_auctions[i]['id']?.toString() == auctionId) {
            _auctions[i] = {
              ..._auctions[i],
              'currentBid':
                  frame.data['currentBid'] ?? _auctions[i]['currentBid'],
              'minNextBid':
                  frame.data['minNextBid'] ?? _auctions[i]['minNextBid'],
              'bidCount': frame.data['bidCount'] ?? _auctions[i]['bidCount'],
              'highestBidderUsername': frame.data['highestBidderUsername'] ??
                  _auctions[i]['highestBidderUsername'],
              'endsAt': frame.data['endsAt'] ?? _auctions[i]['endsAt'],
            };
            break;
          }
        }
      });
    } else if (frame.type == 'auction_sold') {
      final auctionId = frame.data['auctionId']?.toString();
      if (auctionId == null) return;
      setState(() {
        _auctions.removeWhere((a) => a['id']?.toString() == auctionId);
      });
    }
  }

  Future<void> _loadCurrentTab() async {
    setState(() => _loading = true);
    try {
      final dio = ApiClient.instance.dio;
      if (_segment == 0) {
        final params = <String, dynamic>{};
        if (_selectedCategory != 'all') {
          params['category'] = _selectedCategory;
        }
        final res = await dio.get<Map<String, dynamic>>(
          '/api/exchange',
          queryParameters: params,
        );
        final rawItems = (res.data?['items'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (!mounted) return;
        setState(() => _exchangeItems = rawItems);
        // Hydrate sparkline histories for top visible items.
        for (final item in rawItems.take(8)) {
          final id = item['itemId']?.toString();
          if (id != null && !_priceHistories.containsKey(id)) {
            _fetchHistory(id);
          }
        }
      } else if (_segment == 1) {
        final res = await dio.get<Map<String, dynamic>>(
          '/api/auctions',
          queryParameters: {'status': 'active', 'sort': 'ending'},
        );
        final list = (res.data?['auctions'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        if (mounted) setState(() => _auctions = list);
      } else if (_segment == 2) {
        final res = await dio.get<Map<String, dynamic>>('/api/bank');
        if (mounted) setState(() => _bank = res.data);
      } else if (_segment == 3) {
        final res = await dio.get<Map<String, dynamic>>('/api/vault');
        final list = (res.data?['items'] as List? ?? const [])
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        final readyCount = (res.data?['readyCount'] as num?)?.toInt() ?? 0;
        if (mounted) {
          setState(() {
            _vaultItems = list;
            _vaultReadyCount = readyCount;
          });
        }
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _fetchHistory(String itemId) async {
    try {
      final res = await ApiClient.instance.dio.get<Map<String, dynamic>>(
        '/api/exchange/$itemId/history',
        queryParameters: {'range': '24h'},
      );
      final pts = (res.data?['points'] as List? ?? const [])
          .whereType<Map>()
          .map((p) => (p['buyPrice'] as num?)?.toDouble() ?? 0.0)
          .where((v) => v > 0)
          .toList();
      if (mounted && pts.length >= 2) {
        setState(() => _priceHistories[itemId] = pts);
      }
    } catch (_) {
      // Optional sparkline fetch.
    }
  }

  Future<void> _openTradeSheet(Map<String, dynamic> item) async {
    final itemId = item['itemId']?.toString() ?? '';
    final name = item['name']?.toString() ?? itemId;
    final buyPrice = (item['buyPrice'] as num?)?.toInt() ?? 0;
    final sellPrice = (item['sellPrice'] as num?)?.toInt() ?? 0;
    final stockHeld = (item['stockHeld'] as num?)?.toInt() ?? 0;

    if (!_priceHistories.containsKey(itemId)) {
      await _fetchHistory(itemId);
    }
    if (!mounted) return;

    final qtyCtrl = TextEditingController(text: '1');
    bool busy = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: IceColors.bgSurface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final qty = (int.tryParse(qtyCtrl.text.trim()) ?? 1).clamp(1, 10000);
            final prices = _priceHistories[itemId] ?? const <double>[];

            Future<void> executeTrade(bool isBuy) async {
              if (busy) return;
              setModalState(() => busy = true);
              try {
                final endpoint = isBuy
                    ? '/api/exchange/instant-buy'
                    : '/api/exchange/instant-sell';
                final res = await ApiClient.instance.dio
                    .post<Map<String, dynamic>>(
                  endpoint,
                  data: {'itemId': itemId, 'quantity': qty},
                );
                final purse = (res.data?['purseGlaci'] as num?)?.toInt();
                if (purse != null) {
                  ref.read(authProvider.notifier).updatePurseGlaci(purse);
                }
                if (mounted) {
                  Navigator.of(ctx).pop();
                  showIceToast(
                    context,
                    isBuy
                        ? 'Ai cumpărat ${qty}x $name!'
                        : 'Ai vândut ${qty}x $name!',
                  );
                  await _loadCurrentTab();
                }
              } catch (err) {
                if (mounted) {
                  showIceToast(
                    context,
                    extractApiError(err).message,
                    isError: true,
                  );
                }
              } finally {
                if (ctx.mounted) setModalState(() => busy = false);
              }
            }

            return Padding(
              padding: EdgeInsets.fromLTRB(
                18,
                16,
                18,
                MediaQuery.of(ctx).viewInsets.bottom + 24,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(name, style: headingStyle(fontSize: 18)),
                      ),
                      RarityBadge(
                        rarity: item['rarity']?.toString() ?? 'common',
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  IceCard(
                    padding: const EdgeInsets.all(12),
                    child: MiniPriceChart(
                      prices: prices,
                      height: 110,
                      interactive: true,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Cumpărare: ${formatGlaci(buyPrice)} G',
                        style: monoStyle(color: IceColors.mint),
                      ),
                      Text(
                        'Vânzare: ${formatGlaci(sellPrice)} G',
                        style: monoStyle(color: IceColors.gold),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'În Seiful tău: ${formatGlaci(stockHeld)} buc.',
                    style: const TextStyle(
                      color: IceColors.textMuted,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 12),
                  CupertinoTextField(
                    controller: qtyCtrl,
                    keyboardType: TextInputType.number,
                    style: monoStyle(fontSize: 15),
                    placeholder: 'Cantitate (1..10000)',
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 11,
                    ),
                    decoration: BoxDecoration(
                      color: IceColors.bgElevated,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: IceColors.borderFrost),
                    ),
                    onChanged: (_) => setModalState(() {}),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: CupertinoButton(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          color: IceColors.mint,
                          borderRadius: BorderRadius.circular(12),
                          onPressed: busy ? null : () => executeTrade(true),
                          child: Text(
                            'Cumpără (${formatCompactGlaci(buyPrice * qty)} G)',
                            style: const TextStyle(
                              color: IceColors.bgDeep,
                              fontWeight: FontWeight.w700,
                              fontSize: 13,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: CupertinoButton(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          color: IceColors.gold,
                          borderRadius: BorderRadius.circular(12),
                          onPressed: (busy || stockHeld <= 0)
                              ? null
                              : () => executeTrade(false),
                          child: Text(
                            'Vinde (${formatCompactGlaci(sellPrice * qty)} G)',
                            style: const TextStyle(
                              color: IceColors.bgDeep,
                              fontWeight: FontWeight.w700,
                              fontSize: 13,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    );
    qtyCtrl.dispose();
  }

  Future<void> _placeBid(Map<String, dynamic> auction) async {
    final id = auction['id']?.toString() ?? '';
    final minNext = (auction['minNextBid'] as num?)?.toInt() ?? 1;
    final ctrl = TextEditingController(text: '$minNext');

    final confirmedAmount = await showCupertinoDialog<int>(
      context: context,
      builder: (ctx) => CupertinoAlertDialog(
        title: Text('Licitează: ${auction['itemName']}'),
        content: Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Column(
            children: [
              Text('Minim următor: ${formatGlaci(minNext)} Glaci'),
              const SizedBox(height: 10),
              CupertinoTextField(
                controller: ctrl,
                keyboardType: TextInputType.number,
                style: monoStyle(color: IceColors.textPrimary),
                decoration: BoxDecoration(
                  color: IceColors.bgElevated,
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
            ],
          ),
        ),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Anulează'),
          ),
          CupertinoDialogAction(
            isDefaultAction: true,
            onPressed: () {
              final amt = int.tryParse(ctrl.text.trim()) ?? 0;
              Navigator.of(ctx).pop(amt);
            },
            child: const Text('Licitează'),
          ),
        ],
      ),
    );
    ctrl.dispose();

    if (confirmedAmount == null || confirmedAmount < minNext) return;
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/auctions/$id/bid',
        data: {'amount': confirmedAmount},
      );
      final purse = (res.data?['purseGlaci'] as num?)?.toInt();
      if (purse != null) {
        ref.read(authProvider.notifier).updatePurseGlaci(purse);
      }
      if (mounted) {
        showIceToast(
          context,
          'Ofertă de ${formatGlaci(confirmedAmount)} Glaci plasată!',
        );
        await _loadCurrentTab();
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    }
  }

  Future<void> _bankAction(String endpoint, {bool needsAmount = false}) async {
    try {
      final body = <String, dynamic>{};
      if (needsAmount) {
        final amt = int.tryParse(_bankAmountCtrl.text.trim()) ?? 0;
        if (amt < 1) {
          showIceToast(context, 'Introdu o sumă validă (>= 1).', isError: true);
          return;
        }
        body['amount'] = amt;
      }
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        endpoint,
        data: body,
      );
      final data = res.data ?? const {};
      final bankObj = data['bank'] is Map<String, dynamic>
          ? data['bank'] as Map<String, dynamic>
          : data;
      final purse = (bankObj['purseGlaci'] as num?)?.toInt();
      if (purse != null) {
        ref.read(authProvider.notifier).updatePurseGlaci(purse);
      }
      if (mounted) {
        setState(() => _bank = bankObj);
        showIceToast(context, 'Operațiune bancară finalizată cu succes!');
      }
    } catch (err) {
      if (mounted) {
        showIceToast(context, extractApiError(err).message, isError: true);
      }
    }
  }

  Future<void> _claimAllVault() async {
    try {
      final res = await ApiClient.instance.dio.post<Map<String, dynamic>>(
        '/api/vault/claim-all',
        data: const <String, dynamic>{},
      );
      final count = (res.data?['queuedCount'] as num?)?.toInt() ?? 0;
      if (mounted) {
        showIceToast(
          context,
          '$count iteme trimise în coada Minecraft (/claim)!',
        );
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
                        child: Text(
                          'PIAȚĂ & ECONOMIE',
                          style: headingStyle(fontSize: 19),
                        ),
                      ),
                      if (user != null)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: IceColors.gold.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: IceColors.gold.withValues(alpha: 0.4),
                            ),
                          ),
                          child: Text(
                            '${formatCompactGlaci(user.glaci)} G',
                            style: monoStyle(fontSize: 12, color: IceColors.gold),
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
                        child: Text('Piață', style: TextStyle(fontSize: 12)),
                      ),
                      1: Padding(
                        padding: EdgeInsets.symmetric(vertical: 7),
                        child:
                            Text('Licitații', style: TextStyle(fontSize: 12)),
                      ),
                      2: Padding(
                        padding: EdgeInsets.symmetric(vertical: 7),
                        child: Text('Bancă', style: TextStyle(fontSize: 12)),
                      ),
                      3: Padding(
                        padding: EdgeInsets.symmetric(vertical: 7),
                        child: Text('Seif', style: TextStyle(fontSize: 12)),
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
              child: CustomScrollView(
                physics: const BouncingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                slivers: [
                  CupertinoSliverRefreshControl(onRefresh: _loadCurrentTab),
                  SliverPadding(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 100),
                    sliver: _buildSegmentSliver(),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSegmentSliver() {
    if (_loading) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: Center(child: CupertinoActivityIndicator()),
      );
    }
    switch (_segment) {
      case 0:
        return _buildExchangeSliver();
      case 1:
        return _buildAuctionsSliver();
      case 2:
        return _buildBankSliver();
      case 3:
      default:
        return _buildVaultSliver();
    }
  }

  Widget _buildExchangeSliver() {
    const categories = [
      ('all', 'Toate'),
      ('ore', 'Minereuri'),
      ('relic', 'Relicve'),
      ('essence', 'Esențe'),
      ('gear', 'Echipament'),
      ('consumable', 'Consumabile'),
    ];

    return SliverList(
      delegate: SliverChildListDelegate([
        SizedBox(
          height: 36,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: categories.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, idx) {
              final (key, label) = categories[idx];
              final selected = _selectedCategory == key;
              return GestureDetector(
                onTap: () {
                  setState(() => _selectedCategory = key);
                  _loadCurrentTab();
                },
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: selected
                        ? IceColors.iceCyan.withValues(alpha: 0.2)
                        : IceColors.bgSurface,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(
                      color: selected
                          ? IceColors.iceCyan
                          : IceColors.borderFrost,
                    ),
                  ),
                  child: Text(
                    label,
                    style: TextStyle(
                      color: selected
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
        const SizedBox(height: 12),
        if (_exchangeItems.isEmpty)
          const IceEmptyState(
            icon: Icons.candlestick_chart_rounded,
            title: 'Piața este goală',
            message: 'Niciun item găsit în această categorie.',
          )
        else
          ..._exchangeItems.map((item) {
            final itemId = item['itemId']?.toString() ?? '';
            final buyPrice = (item['buyPrice'] as num?)?.toInt() ?? 0;
            final sellPrice = (item['sellPrice'] as num?)?.toInt() ?? 0;
            final change = (item['change24hPct'] as num?)?.toDouble() ?? 0.0;
            final stockHeld = (item['stockHeld'] as num?)?.toInt() ?? 0;
            final up = change >= 0;
            final prices = _priceHistories[itemId] ?? const <double>[];

            return IceCard(
              margin: const EdgeInsets.only(bottom: 10),
              onTap: () => _openTradeSheet(item),
              child: Row(
                children: [
                  Expanded(
                    flex: 5,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          item['name']?.toString() ?? itemId,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: headingStyle(fontSize: 14),
                        ),
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            RarityBadge(
                              rarity: item['rarity']?.toString() ?? 'common',
                              compact: true,
                            ),
                            if (stockHeld > 0) ...[
                              const SizedBox(width: 6),
                              Text(
                                'Seif: $stockHeld',
                                style: monoStyle(
                                  fontSize: 10,
                                  color: IceColors.frost,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    flex: 3,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      child: MiniPriceChart(prices: prices, height: 36),
                    ),
                  ),
                  Expanded(
                    flex: 4,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          '${formatGlaci(buyPrice)} G',
                          style: monoStyle(fontSize: 13),
                        ),
                        Text(
                          'V: ${formatGlaci(sellPrice)}',
                          style: monoStyle(
                            fontSize: 10,
                            color: IceColors.textMuted,
                          ),
                        ),
                        Text(
                          '${up ? '+' : ''}${change.toStringAsFixed(2)}%',
                          style: monoStyle(
                            fontSize: 11,
                            color: up ? IceColors.mint : IceColors.crimson,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            );
          }),
      ]),
    );
  }

  Widget _buildAuctionsSliver() {
    if (_auctions.isEmpty) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: Icons.gavel_rounded,
          title: 'Nicio Licitație Activă',
          message: 'Revino la Noaptea Polară sau urmărește live ofertele noi.',
        ),
      );
    }

    return SliverList(
      delegate: SliverChildBuilderDelegate(
        (context, index) {
          final a = _auctions[index];
          final currentBid = (a['currentBid'] as num?)?.toInt() ?? 0;
          final minNext = (a['minNextBid'] as num?)?.toInt() ?? 0;
          final qty = (a['quantity'] as num?)?.toInt() ?? 1;
          final bids = (a['bidCount'] as num?)?.toInt() ?? 0;
          final endsAt = DateTime.tryParse(a['endsAt']?.toString() ?? '');
          final remSec = endsAt == null
              ? 0
              : endsAt.difference(DateTime.now().toUtc()).inSeconds;

          return IceCard(
            margin: const EdgeInsets.only(bottom: 10),
            borderColor: IceColors.mythic.withValues(alpha: 0.3),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        '${qty}x ${a['itemName']}',
                        style: headingStyle(fontSize: 15),
                      ),
                    ),
                    RarityBadge(rarity: a['rarity']?.toString() ?? 'rare'),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  'Vânzător: ${a['sellerUsername']} • Oferte: $bids • Lider: ${a['highestBidderUsername'] ?? 'Nimeni'}',
                  style: const TextStyle(
                    color: IceColors.textMuted,
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Ofertă Curentă: ${formatGlaci(currentBid)} G',
                            style: monoStyle(color: IceColors.gold),
                          ),
                          Text(
                            'Rămas: ${formatDurationShort(remSec)}',
                            style: monoStyle(
                              fontSize: 11,
                              color: remSec < 300
                                  ? IceColors.crimson
                                  : IceColors.frost,
                            ),
                          ),
                        ],
                      ),
                    ),
                    CupertinoButton(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 8,
                      ),
                      color: IceColors.iceCyan,
                      borderRadius: BorderRadius.circular(10),
                      onPressed: () => _placeBid(a),
                      child: Text(
                        'Licitează ${formatCompactGlaci(minNext)}',
                        style: const TextStyle(
                          color: IceColors.bgDeep,
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          );
        },
        childCount: _auctions.length,
      ),
    );
  }

  Widget _buildBankSliver() {
    final b = _bank;
    if (b == null) {
      return const SliverFillRemaining(
        hasScrollBody: false,
        child: IceEmptyState(
          icon: Icons.account_balance_rounded,
          title: 'Banca Nordului Indisponibilă',
          message: 'Trage în jos pentru a reîncărca starea contului bancar.',
        ),
      );
    }

    final tier = (b['tier'] as num?)?.toInt() ?? 1;
    final tierName = b['tierName']?.toString() ?? 'Seif Boreal';
    final balance = (b['balance'] as num?)?.toInt() ?? 0;
    final capacity = (b['capacity'] as num?)?.toInt() ?? 1;
    final interestPct = (b['interestRatePct'] as num?)?.toDouble() ?? 0;
    final pendingInterest = (b['pendingInterest'] as num?)?.toInt() ?? 0;
    final upgradeCost = (b['upgradeCost'] as num?)?.toInt();
    final fillPct = (balance / (capacity > 0 ? capacity : 1)).clamp(0.0, 1.0);

    return SliverList(
      delegate: SliverChildListDelegate([
        IceCard(
          borderColor: IceColors.gold.withValues(alpha: 0.35),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(tierName, style: headingStyle(fontSize: 18)),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: IceColors.gold.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      'TIER $tier/5 • ${interestPct.toStringAsFixed(1)}%/24h',
                      style: monoStyle(fontSize: 11, color: IceColors.gold),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Text(
                '${formatGlaci(balance)} Glaci',
                style: monoStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.w800,
                  color: IceColors.iceCyan,
                ),
              ),
              Text(
                'Capacitate: ${formatGlaci(capacity)} Glaci',
                style: const TextStyle(
                  color: IceColors.textMuted,
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: fillPct,
                  minHeight: 7,
                  backgroundColor: IceColors.bgDeep,
                  valueColor:
                      const AlwaysStoppedAnimation<Color>(IceColors.gold),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        IceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Sumă Depunere / Retragere',
                style: TextStyle(
                  color: IceColors.textSecondary,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 8),
              CupertinoTextField(
                controller: _bankAmountCtrl,
                keyboardType: TextInputType.number,
                style: monoStyle(fontSize: 15),
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 11,
                ),
                decoration: BoxDecoration(
                  color: IceColors.bgElevated,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: IceColors.borderFrost),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: CupertinoButton(
                      padding: const EdgeInsets.symmetric(vertical: 11),
                      color: IceColors.mint,
                      borderRadius: BorderRadius.circular(10),
                      onPressed: () =>
                          _bankAction('/api/bank/deposit', needsAmount: true),
                      child: const Text(
                        'Depune',
                        style: TextStyle(
                          color: IceColors.bgDeep,
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: CupertinoButton(
                      padding: const EdgeInsets.symmetric(vertical: 11),
                      color: IceColors.bgElevated,
                      borderRadius: BorderRadius.circular(10),
                      onPressed: () =>
                          _bankAction('/api/bank/withdraw', needsAmount: true),
                      child: const Text(
                        'Retrage',
                        style: TextStyle(
                          color: IceColors.iceCyan,
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: CupertinoButton(
                padding: const EdgeInsets.symmetric(vertical: 12),
                color: IceColors.iceCyan,
                borderRadius: BorderRadius.circular(12),
                onPressed: () => _bankAction('/api/bank/claim-interest'),
                child: Text(
                  'Dobândă (+${formatCompactGlaci(pendingInterest)} G)',
                  style: const TextStyle(
                    color: IceColors.bgDeep,
                    fontWeight: FontWeight.w700,
                    fontSize: 12,
                  ),
                ),
              ),
            ),
            if (upgradeCost != null) ...[
              const SizedBox(width: 10),
              Expanded(
                child: CupertinoButton(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  color: IceColors.gold,
                  borderRadius: BorderRadius.circular(12),
                  onPressed: () => _bankAction('/api/bank/upgrade'),
                  child: Text(
                    'Upgrade (${formatCompactGlaci(upgradeCost)} G)',
                    style: const TextStyle(
                      color: IceColors.bgDeep,
                      fontWeight: FontWeight.w700,
                      fontSize: 12,
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ]),
    );
  }

  Widget _buildVaultSliver() {
    return SliverList(
      delegate: SliverChildListDelegate([
        IceCard(
          borderColor: IceColors.mint.withValues(alpha: 0.35),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Seiful /claim', style: headingStyle(fontSize: 16)),
                    Text(
                      '$_vaultReadyCount iteme pregătite pentru livrare în Minecraft',
                      style: const TextStyle(
                        color: IceColors.textMuted,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              CupertinoButton(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 9,
                ),
                color: IceColors.mint,
                borderRadius: BorderRadius.circular(10),
                onPressed: _vaultReadyCount > 0 ? _claimAllVault : null,
                child: const Text(
                  'Trimite /claim',
                  style: TextStyle(
                    color: IceColors.bgDeep,
                    fontWeight: FontWeight.w700,
                    fontSize: 12,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (_vaultItems.isEmpty)
          const IceEmptyState(
            icon: CupertinoIcons.cube_box_fill,
            title: 'Seiful este gol',
            message:
                'Itemele cumpărate pe Piață, din Licitații sau Extractoare apar aici.',
          )
        else
          ..._vaultItems.map((v) {
            final status = v['status']?.toString() ?? 'ready';
            final statusColor = status == 'ready'
                ? IceColors.mint
                : status == 'queued_mc'
                    ? IceColors.gold
                    : IceColors.textMuted;
            return IceCard(
              margin: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${v['quantity']}x ${v['itemName']}',
                          style: headingStyle(fontSize: 14),
                        ),
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            RarityBadge(
                              rarity: v['rarity']?.toString() ?? 'common',
                              compact: true,
                            ),
                            const SizedBox(width: 8),
                            Text(
                              'Sursă: ${v['source']}',
                              style: const TextStyle(
                                color: IceColors.textMuted,
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: statusColor.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      status.toUpperCase(),
                      style: monoStyle(fontSize: 10, color: statusColor),
                    ),
                  ),
                ],
              ),
            );
          }),
      ]),
    );
  }
}
