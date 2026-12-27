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
  final int? requestedSegment;
  final int segmentRequestSeq;

  const MarketScreen({
    super.key,
    this.requestedSegment,
    this.segmentRequestSeq = 0,
  });

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen> {
  int _segment = 0; // 0 Piață, 1 Licitații, 2 Bancă, 3 Seif
  bool _loading = true;
  bool _exchangeGridView = false;
  String _selectedCategory = 'all';
  int? _selectedVaultIdx;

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
    if (widget.requestedSegment != null) {
      _segment = widget.requestedSegment!.clamp(0, 3);
    }
    _loadCurrentTab();
    _wsSub = LiveWsService.instance.frames.listen(_handleWsFrame);
  }

  @override
  void didUpdateWidget(covariant MarketScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.segmentRequestSeq != oldWidget.segmentRequestSeq &&
        widget.requestedSegment != null) {
      final target = widget.requestedSegment!.clamp(0, 3);
      if (target != _segment) {
        setState(() => _segment = target);
      }
      _loadCurrentTab();
    }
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
            if (list.isEmpty) {
              _selectedVaultIdx = null;
            } else if (_selectedVaultIdx == null ||
                _selectedVaultIdx! >= list.length) {
              _selectedVaultIdx = 0;
            }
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
    final category = item['category']?.toString();
    final rarity = item['rarity']?.toString() ?? 'common';
    final rCol = rarityColor(rarity);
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
      backgroundColor: IceColors.deepslate,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.zero,
        side: BorderSide(color: IceColors.gold, width: 2),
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
                if (ctx.mounted) {
                  Navigator.of(ctx).pop();
                }
                if (mounted) {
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

            return Container(
              decoration: const BoxDecoration(
                color: IceColors.deepslate,
                border: Border(
                  top: BorderSide(color: IceColors.bevelHighlight, width: 2),
                ),
              ),
              padding: EdgeInsets.fromLTRB(
                16,
                12,
                16,
                MediaQuery.of(ctx).viewInsets.bottom + 24,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                  Center(
                    child: Container(
                      width: 46,
                      height: 4,
                      color: IceColors.bevelLight,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      McSlot(
                        size: 46,
                        accentColor: rCol,
                        showRarityBar: true,
                        stackCount: stockHeld > 0 ? '$stockHeld' : null,
                        stackColor: IceColors.iceCyan,
                        child: Icon(
                          mcItemIcon(category, name),
                          color: rCol,
                          size: 22,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              name.toUpperCase(),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: headingStyle(
                                fontSize: 13,
                                color: IceColors.goldLight,
                              ),
                            ),
                            const SizedBox(height: 4),
                            RarityBadge(rarity: rarity),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const RpgDivider(verticalPadding: 10),
                  IceCard(
                    padding: const EdgeInsets.all(10),
                    surfaceColor: IceColors.slotBg,
                    borderColor: IceColors.iceCyan,
                    showRivets: false,
                    child: MiniPriceChart(
                      prices: prices,
                      height: 112,
                      interactive: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Cumpărare: ${formatGlaci(buyPrice)} G',
                        style: monoStyle(
                          fontSize: 12,
                          color: IceColors.xpGreen,
                        ),
                      ),
                      Text(
                        'Vânzare: ${formatGlaci(sellPrice)} G',
                        style: monoStyle(
                          fontSize: 12,
                          color: IceColors.goldLight,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'În Seiful tău: ${formatGlaci(stockHeld)} buc.',
                    style: bodyStyle(
                      color: IceColors.textMuted,
                      fontSize: 11.5,
                    ),
                  ),
                  const SizedBox(height: 10),
                  OreSlider(
                    value: qty.clamp(1, 64),
                    min: 1,
                    max: 64,
                    segments: 16,
                    label: 'Cantitate Rapidă (1–64)',
                    valueFormatter: (v) => '${v}x',
                    onChanged: busy
                        ? null
                        : (nextQty) {
                            final nextText = '$nextQty';
                            qtyCtrl.value = TextEditingValue(
                              text: nextText,
                              selection: TextSelection.collapsed(
                                offset: nextText.length,
                              ),
                            );
                            setModalState(() {});
                          },
                  ),
                  const SizedBox(height: 8),
                  CupertinoTextField(
                    controller: qtyCtrl,
                    keyboardType: TextInputType.number,
                    style: monoStyle(fontSize: 15),
                    placeholder: 'Cantitate (1..10000)',
                    placeholderStyle: bodyStyle(
                      color: IceColors.textMuted,
                      fontSize: 12.5,
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: mcFieldDecoration(),
                    onChanged: (_) => setModalState(() {}),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: RpgGoldButton.emerald(
                          label: 'Cumpără ${formatCompactGlaci(buyPrice * qty)}',
                          compact: true,
                          height: 42,
                          loading: busy,
                          onPressed: () => executeTrade(true),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: RpgGoldButton(
                          label: 'Vinde ${formatCompactGlaci(sellPrice * qty)}',
                          compact: true,
                          height: 42,
                          onPressed: (busy || stockHeld <= 0)
                              ? null
                              : () => executeTrade(false),
                        ),
                      ),
                    ],
                  ),
                ],
                ),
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

    final confirmedAmount = await showMcDialog<int>(
      context: context,
      title: 'Licitează: ${auction['itemName']}',
      accent: IceColors.mythic,
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            'Minim următor: ${formatGlaci(minNext)} Glaci',
            style: bodyStyle(color: IceColors.textSecondary, fontSize: 12.5),
          ),
          const SizedBox(height: 10),
          CupertinoTextField(
            controller: ctrl,
            keyboardType: TextInputType.number,
            style: monoStyle(color: IceColors.goldLight, fontSize: 15),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: mcFieldDecoration(accent: IceColors.mythic),
          ),
        ],
      ),
      actions: [
        RpgGoldButton.iron(
          label: 'Anulează',
          compact: true,
          onPressed: () => Navigator.of(context).pop(),
        ),
        RpgGoldButton.emerald(
          label: 'Licitează',
          compact: true,
          onPressed: () {
            final amt = int.tryParse(ctrl.text.trim()) ?? 0;
            Navigator.of(context).pop(amt);
          },
        ),
      ],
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
                          'PIAȚĂ & ECONOMIE',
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
                            horizontal: 9,
                            vertical: 4.5,
                          ),
                          decoration: mcFieldDecoration(accent: IceColors.gold),
                          child: Text(
                            '${formatCompactGlaci(user.glaci)} G',
                            style: monoStyle(
                              fontSize: 11.5,
                              color: IceColors.goldLight,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const RpgDivider(verticalPadding: 8),
                  RpgSegmentedBar(
                    labels: const ['Piață', 'Licitații', 'Bancă', 'Seif'],
                    selectedIndex: _segment,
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
              child: CustomScrollView(
                physics: const BouncingScrollPhysics(
                  parent: AlwaysScrollableScrollPhysics(),
                ),
                slivers: [
                  CupertinoSliverRefreshControl(onRefresh: _loadCurrentTab),
                  SliverPadding(
                    padding: EdgeInsets.fromLTRB(14, 4, 14, bottomPad),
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
        child: Center(
          child: CupertinoActivityIndicator(color: IceColors.gold),
        ),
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
        Row(
          children: [
            Expanded(
              child: SizedBox(
                height: 32,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: categories.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 6),
                  itemBuilder: (_, idx) {
                    final (key, label) = categories[idx];
                    return RpgChip(
                      label: label.toUpperCase(),
                      selected: _selectedCategory == key,
                      activeColor: IceColors.goldLight,
                      onTap: () {
                        setState(() => _selectedCategory = key);
                        _loadCurrentTab();
                      },
                    );
                  },
                ),
              ),
            ),
            const SizedBox(width: 6),
            McSlot(
              size: 32,
              padding: EdgeInsets.zero,
              selected: _exchangeGridView,
              accentColor: IceColors.iceCyan,
              onTap: () =>
                  setState(() => _exchangeGridView = !_exchangeGridView),
              child: Icon(
                _exchangeGridView
                    ? Icons.view_list_rounded
                    : Icons.grid_view_rounded,
                size: 16,
                color: _exchangeGridView
                    ? IceColors.selectorWhite
                    : IceColors.iceCyan,
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        if (_exchangeItems.isEmpty)
          const IceEmptyState(
            icon: Icons.candlestick_chart_rounded,
            title: 'Piața este goală',
            message: 'Niciun item găsit în această categorie.',
          )
        else if (_exchangeGridView)
          _buildExchangeSlotGrid()
        else
          ..._exchangeItems.map(_buildExchangeRow),
      ]),
    );
  }

  /// Authentic 3-column Minecraft Chest Grid view for Exchange market items.
  Widget _buildExchangeSlotGrid() {
    return IceCard(
      padding: const EdgeInsets.all(10),
      borderColor: IceColors.bevelLight,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'CHEST PIAȚĂ • ${_exchangeItems.length} ITEME',
            style: pixelStyle(
              fontSize: 8,
              color: IceColors.goldLight,
              letterSpacing: 0.4,
            ),
          ),
          const SizedBox(height: 8),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: _exchangeItems.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 3,
              crossAxisSpacing: 8,
              mainAxisSpacing: 8,
              childAspectRatio: 0.88,
            ),
            itemBuilder: (_, idx) {
              final item = _exchangeItems[idx];
              final itemId = item['itemId']?.toString() ?? '';
              final name = item['name']?.toString() ?? itemId;
              final rarity = item['rarity']?.toString() ?? 'common';
              final rCol = rarityColor(rarity);
              final buyPrice = (item['buyPrice'] as num?)?.toInt() ?? 0;
              final stockHeld = (item['stockHeld'] as num?)?.toInt() ?? 0;
              final change = (item['change24hPct'] as num?)?.toDouble() ?? 0.0;
              final up = change >= 0;

              return McSlot(
                accentColor: rCol,
                showRarityBar: true,
                stackCount: stockHeld > 0 ? '$stockHeld' : null,
                stackColor: IceColors.iceCyan,
                padding: const EdgeInsets.fromLTRB(5, 6, 5, 6),
                onTap: () => _openTradeSheet(item),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Icon(
                      mcItemIcon(item['category']?.toString(), name),
                      color: rCol,
                      size: 24,
                    ),
                    Text(
                      name,
                      maxLines: 2,
                      textAlign: TextAlign.center,
                      overflow: TextOverflow.ellipsis,
                      style: bodyStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        color: IceColors.textPrimary,
                        height: 1.1,
                      ),
                    ),
                    Column(
                      children: [
                        Text(
                          '${formatCompactGlaci(buyPrice)} G',
                          style: monoStyle(
                            fontSize: 10,
                            color: IceColors.goldLight,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          '${up ? '+' : ''}${change.toStringAsFixed(1)}%',
                          style: monoStyle(
                            fontSize: 8.5,
                            color: up ? IceColors.xpGreen : IceColors.crimson,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildExchangeRow(Map<String, dynamic> item) {
    final itemId = item['itemId']?.toString() ?? '';
    final name = item['name']?.toString() ?? itemId;
    final rarity = item['rarity']?.toString() ?? 'common';
    final rCol = rarityColor(rarity);
    final buyPrice = (item['buyPrice'] as num?)?.toInt() ?? 0;
    final sellPrice = (item['sellPrice'] as num?)?.toInt() ?? 0;
    final change = (item['change24hPct'] as num?)?.toDouble() ?? 0.0;
    final stockHeld = (item['stockHeld'] as num?)?.toInt() ?? 0;
    final up = change >= 0;
    final prices = _priceHistories[itemId] ?? const <double>[];

    return IceCard(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(10),
      borderColor: rCol.withValues(alpha: 0.45),
      showRivets: false,
      onTap: () => _openTradeSheet(item),
      child: Row(
        children: [
          McSlot(
            size: 46,
            accentColor: rCol,
            showRarityBar: true,
            stackCount: stockHeld > 0 ? '$stockHeld' : null,
            stackColor: IceColors.iceCyan,
            padding: EdgeInsets.zero,
            child: Icon(
              mcItemIcon(item['category']?.toString(), name),
              color: rCol,
              size: 20,
            ),
          ),
          const SizedBox(width: 9),
          Expanded(
            flex: 5,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: headingStyle(
                    fontSize: 10.5,
                    color: IceColors.textPrimary,
                    letterSpacing: 0.25,
                  ),
                ),
                const SizedBox(height: 4),
                RarityBadge(rarity: rarity, compact: true),
              ],
            ),
          ),
          Expanded(
            flex: 3,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: MiniPriceChart(prices: prices, height: 34),
            ),
          ),
          Expanded(
            flex: 4,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  '${formatGlaci(buyPrice)} G',
                  style: monoStyle(
                    fontSize: 12,
                    color: IceColors.goldLight,
                  ),
                ),
                Text(
                  'V: ${formatGlaci(sellPrice)}',
                  style: monoStyle(
                    fontSize: 9.5,
                    color: IceColors.textMuted,
                  ),
                ),
                Text(
                  '${up ? '+' : ''}${change.toStringAsFixed(2)}%',
                  style: monoStyle(
                    fontSize: 10.5,
                    color: up ? IceColors.xpGreen : IceColors.crimson,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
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
          final rarity = a['rarity']?.toString() ?? 'rare';
          final rCol = rarityColor(rarity);
          final endsAt = DateTime.tryParse(a['endsAt']?.toString() ?? '');
          final remSec = endsAt == null
              ? 0
              : endsAt.difference(DateTime.now().toUtc()).inSeconds;

          return IceCard(
            margin: const EdgeInsets.only(bottom: 10),
            borderColor: IceColors.mythic.withValues(alpha: 0.7),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    McSlot(
                      size: 46,
                      accentColor: rCol,
                      showRarityBar: true,
                      stackCount: '$qty',
                      stackColor: IceColors.goldLight,
                      padding: EdgeInsets.zero,
                      child: Icon(
                        mcItemIcon(null, a['itemName']?.toString()),
                        color: rCol,
                        size: 20,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${a['itemName']}',
                            style: headingStyle(
                              fontSize: 11.5,
                              color: IceColors.goldLight,
                            ),
                          ),
                          const SizedBox(height: 4),
                          RarityBadge(rarity: rarity, compact: true),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 7),
                Text(
                  'Vânzător: ${a['sellerUsername']} • Oferte: $bids • Lider: ${a['highestBidderUsername'] ?? 'Nimeni'}',
                  style: bodyStyle(
                    color: IceColors.textMuted,
                    fontSize: 11.5,
                  ),
                ),
                const RpgDivider(verticalPadding: 9),
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Ofertă: ${formatGlaci(currentBid)} G',
                            style: monoStyle(
                              color: IceColors.goldLight,
                              fontSize: 13,
                            ),
                          ),
                          Text(
                            'Rămas: ${formatDurationShort(remSec)}',
                            style: monoStyle(
                              fontSize: 10.5,
                              color: remSec < 300
                                  ? IceColors.crimson
                                  : IceColors.iceCyan,
                            ),
                          ),
                        ],
                      ),
                    ),
                    RpgGoldButton(
                      label: 'Licitează ${formatCompactGlaci(minNext)}',
                      compact: true,
                      height: 36,
                      onPressed: () => _placeBid(a),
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
          borderColor: IceColors.gold,
          elevated: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      tierName.toUpperCase(),
                      style: headingStyle(
                        fontSize: 13,
                        color: IceColors.goldLight,
                      ),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 7,
                      vertical: 3,
                    ),
                    decoration: mcFieldDecoration(accent: IceColors.gold),
                    child: Text(
                      'TIER $tier/5 • ${interestPct.toStringAsFixed(1)}%/24h',
                      style: monoStyle(
                        fontSize: 10,
                        color: IceColors.goldLight,
                      ),
                    ),
                  ),
                ],
              ),
              const RpgDivider(verticalPadding: 10),
              Text(
                '${formatGlaci(balance)} Glaci',
                style: monoStyle(
                  fontSize: 23,
                  fontWeight: FontWeight.w800,
                  color: IceColors.goldLight,
                ),
              ),
              Text(
                'Capacitate Trezorerie: ${formatGlaci(capacity)} Glaci',
                style: bodyStyle(
                  color: IceColors.textMuted,
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 10),
              RpgProgressBar(
                value: fillPct,
                color: IceColors.gold,
                endColor: IceColors.goldLight,
                height: 10,
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        IceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'SUMĂ DEPUNERE / RETRAGERE',
                style: pixelStyle(
                  color: IceColors.textSecondary,
                  fontSize: 8.5,
                  letterSpacing: 0.4,
                ),
              ),
              const SizedBox(height: 8),
              CupertinoTextField(
                controller: _bankAmountCtrl,
                keyboardType: TextInputType.number,
                style: monoStyle(fontSize: 15, color: IceColors.goldLight),
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 11,
                ),
                decoration: mcFieldDecoration(),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: RpgGoldButton.emerald(
                      label: 'Depune',
                      compact: true,
                      height: 40,
                      onPressed: () =>
                          _bankAction('/api/bank/deposit', needsAmount: true),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: RpgGoldButton.iron(
                      label: 'Retrage',
                      compact: true,
                      height: 40,
                      onPressed: () =>
                          _bankAction('/api/bank/withdraw', needsAmount: true),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: RpgGoldButton.frost(
                label: 'Dobândă +${formatCompactGlaci(pendingInterest)}',
                compact: true,
                height: 42,
                onPressed: () => _bankAction('/api/bank/claim-interest'),
              ),
            ),
            if (upgradeCost != null) ...[
              const SizedBox(width: 8),
              Expanded(
                child: RpgGoldButton(
                  label: 'Upgrade ${formatCompactGlaci(upgradeCost)}',
                  compact: true,
                  height: 42,
                  onPressed: () => _bankAction('/api/bank/upgrade'),
                ),
              ),
            ],
          ],
        ),
      ]),
    );
  }

  /// Authentic Minecraft **Vault /claim Chest UI** built with recessed `McSlot` grid.
  Widget _buildVaultSliver() {
    final selectedItem = (_selectedVaultIdx != null &&
            _selectedVaultIdx! < _vaultItems.length)
        ? _vaultItems[_selectedVaultIdx!]
        : null;

    // Pad chest display to complete rows of 4 (minimum 8 slots)
    final slotCount = _vaultItems.isEmpty
        ? 0
        : ((_vaultItems.length <= 8)
            ? 8
            : (((_vaultItems.length + 3) ~/ 4) * 4));

    return SliverList(
      delegate: SliverChildListDelegate([
        IceCard(
          borderColor: IceColors.xpGreen,
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              McSlot(
                size: 42,
                accentColor: IceColors.xpGreen,
                stackCount: '$_vaultReadyCount',
                stackColor: IceColors.xpGreen,
                padding: EdgeInsets.zero,
                child: const Icon(
                  CupertinoIcons.cube_box_fill,
                  color: IceColors.xpGreen,
                  size: 20,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'SEIFUL /CLAIM',
                      style: headingStyle(
                        fontSize: 12.5,
                        color: IceColors.xpGreen,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '$_vaultReadyCount iteme pregătite pentru livrare MC',
                      style: bodyStyle(
                        color: IceColors.textMuted,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              RpgGoldButton.emerald(
                label: 'Trimite',
                compact: true,
                height: 36,
                onPressed: _vaultReadyCount > 0 ? _claimAllVault : null,
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        if (_vaultItems.isEmpty)
          const IceEmptyState(
            icon: CupertinoIcons.cube_box_fill,
            title: 'Cufărul este gol',
            message:
                'Itemele cumpărate pe Piață, din Licitații sau Extractoare apar aici.',
          )
        else ...[
          IceCard(
            padding: const EdgeInsets.all(10),
            borderColor: IceColors.bevelLight,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Cufăr Minecraft • ${_vaultItems.length} sloturi ocupate',
                  style: pixelStyle(
                    fontSize: 7.8,
                    color: IceColors.goldLight,
                  ),
                ),
                const SizedBox(height: 8),
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: slotCount,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 4,
                    crossAxisSpacing: 6,
                    mainAxisSpacing: 6,
                    childAspectRatio: 1.0,
                  ),
                  itemBuilder: (_, idx) {
                    if (idx >= _vaultItems.length) {
                      return const McSlot();
                    }
                    final v = _vaultItems[idx];
                    final rarity = v['rarity']?.toString() ?? 'common';
                    final rCol = rarityColor(rarity);
                    final status = v['status']?.toString() ?? 'ready';
                    final statusCol = status == 'ready'
                        ? IceColors.xpGreen
                        : status == 'queued_mc'
                            ? IceColors.gold
                            : IceColors.textMuted;
                    final qty = (v['quantity'] as num?)?.toInt() ?? 1;

                    return McSlot(
                      selected: _selectedVaultIdx == idx,
                      accentColor: rCol,
                      showRarityBar: true,
                      stackCount: '$qty',
                      stackColor: IceColors.textPrimary,
                      onTap: () => setState(() => _selectedVaultIdx = idx),
                      child: Stack(
                        children: [
                          Center(
                            child: Icon(
                              mcItemIcon(null, v['itemName']?.toString()),
                              size: 24,
                              color: rCol,
                            ),
                          ),
                          Positioned(
                            top: 2,
                            right: 2,
                            child: Container(
                              width: 7,
                              height: 7,
                              decoration: BoxDecoration(
                                color: statusCol,
                                border: Border.all(
                                  color: IceColors.bevelDark,
                                  width: 1,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
          if (selectedItem != null) ...[
            const SizedBox(height: 10),
            _buildSelectedVaultInspector(selectedItem),
          ],
        ],
      ]),
    );
  }

  Widget _buildSelectedVaultInspector(Map<String, dynamic> v) {
    final rarity = v['rarity']?.toString() ?? 'common';
    final rCol = rarityColor(rarity);
    final status = v['status']?.toString() ?? 'ready';
    final statusColor = status == 'ready'
        ? IceColors.xpGreen
        : status == 'queued_mc'
            ? IceColors.gold
            : IceColors.textMuted;

    return IceCard(
      borderColor: rCol,
      elevated: true,
      padding: const EdgeInsets.all(12),
      child: Row(
        children: [
          McSlot(
            size: 50,
            accentColor: rCol,
            showRarityBar: true,
            stackCount: '${v['quantity']}',
            padding: EdgeInsets.zero,
            child: Icon(
              mcItemIcon(null, v['itemName']?.toString()),
              color: rCol,
              size: 24,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${v['quantity']}x ${v['itemName']}',
                  style: headingStyle(
                    fontSize: 11.5,
                    color: IceColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 5),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    RarityBadge(rarity: rarity, compact: true),
                    Text(
                      'Sursă: ${v['source']}',
                      style: bodyStyle(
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
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
            decoration: mcFieldDecoration(accent: statusColor),
            child: Text(
              status.toUpperCase(),
              style: monoStyle(fontSize: 9, color: statusColor),
            ),
          ),
        ],
      ),
    );
  }
}
