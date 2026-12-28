import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/auth_provider.dart';
import '../core/theme.dart';

enum _MarketFilter { all, gear, resources, relics }

class MarketScreen extends ConsumerStatefulWidget {
  const MarketScreen({super.key});

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen> {
  final _searchController = TextEditingController();

  List<MarketItem> _items = const [];
  bool _loading = true;
  String? _error;
  _MarketFilter _filter = _MarketFilter.all;
  String? _buyingId;
  bool _vaultSheetOpen = false;

  @override
  void initState() {
    super.initState();
    _loadMarket();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadMarket({bool silent = false}) async {
    if (!silent && mounted) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final items = await ref.read(apiProvider).market();
      if (!mounted) return;
      setState(() {
        _items = items;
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

  Future<void> _buyItem(MarketItem item, UserModel user, {int quantity = 1}) async {
    if (_buyingId != null) return;
    final total = item.price * quantity;
    if (user.coins < total) {
      showLunarToast(
        context,
        'Fonduri insuficiente pentru ${item.name}.',
        isError: true,
      );
      return;
    }

    setState(() => _buyingId = item.id);
    try {
      final result = await ref
          .read(apiProvider)
          .buyMarketItem(item.id, quantity: quantity);
      ref.read(authProvider.notifier).updateUser(result.user);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      showLunarToast(
        context,
        'Ai cumpărat $quantity× ${item.name} (-${formatNumber(result.spent)} coins).',
      );
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _buyingId = null);
    }
  }

  Future<void> _openVaultSheet() async {
    if (_vaultSheetOpen || !mounted) return;
    _vaultSheetOpen = true;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: LunarColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (_) => const _VaultSheet(),
    );
    _vaultSheetOpen = false;
  }

  bool _matchesFilter(MarketItem item) {
    final c = item.category.toLowerCase();
    return switch (_filter) {
      _MarketFilter.all => true,
      _MarketFilter.gear =>
        c.contains('gear') || c.contains('armor') || c.contains('weapon'),
      _MarketFilter.resources =>
        c.contains('res') || c.contains('block') || c.contains('material'),
      _MarketFilter.relics =>
        c.contains('relic') || c.contains('artifact') || c.contains('myth'),
    };
  }

  IconData _categoryIcon(String category) {
    final c = category.toLowerCase();
    if (c.contains('gear') || c.contains('armor') || c.contains('weapon')) {
      return CupertinoIcons.shield_lefthalf_fill;
    }
    if (c.contains('relic') || c.contains('artifact')) {
      return CupertinoIcons.sparkles;
    }
    return CupertinoIcons.cube_fill;
  }

  @override
  Widget build(BuildContext context) {
    ref.listen<int>(vaultSheetRequestProvider, (prev, next) {
      if (next > (prev ?? 0)) {
        WidgetsBinding.instance.addPostFrameCallback((_) => _openVaultSheet());
      }
    });

    final user = ref.watch(authProvider).valueOrNull;
    if (user == null) {
      return const Center(
        child: CupertinoActivityIndicator(color: LunarColors.ice),
      );
    }

    final query = _searchController.text.trim().toLowerCase();
    final filtered = _items.where((item) {
      if (!_matchesFilter(item)) return false;
      if (query.isEmpty) return true;
      return item.name.toLowerCase().contains(query) ||
          item.seller.toLowerCase().contains(query) ||
          item.rarity.toLowerCase().contains(query);
    }).toList(growable: false);

    const filters = [
      (_MarketFilter.all, 'Toate'),
      (_MarketFilter.gear, 'Gear'),
      (_MarketFilter.resources, 'Resurse'),
      (_MarketFilter.relics, 'Relicve'),
    ];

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
              onRefresh: () => Future.wait([
                _loadMarket(silent: true),
                ref.read(authProvider.notifier).refreshMe(),
              ]),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              sliver: SliverList.list(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Piață',
                          style: LunarTheme.display(
                            size: 22,
                            weight: FontWeight.w700,
                          ),
                        ),
                      ),
                      LunarPill(
                        label: '${formatNumber(user.coins)} coins',
                        useMono: true,
                        dotColor: LunarColors.ice,
                        textColor: LunarColors.textPrimary,
                        backgroundColor: LunarColors.surface,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 11,
                          vertical: 6,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  LunarCard(
                    onTap: _openVaultSheet,
                    padding: const EdgeInsets.all(15),
                    radius: 16,
                    color: user.vaultCount > 0
                        ? LunarColors.ice.withValues(alpha: 0.08)
                        : LunarColors.surface,
                    borderColor: user.vaultCount > 0
                        ? LunarColors.ice.withValues(alpha: 0.28)
                        : LunarColors.border,
                    child: Row(
                      children: [
                        Container(
                          width: 40,
                          height: 40,
                          decoration: BoxDecoration(
                            color: user.vaultCount > 0
                                ? LunarColors.ice.withValues(alpha: 0.14)
                                : LunarColors.elevated,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: user.vaultCount > 0
                                  ? LunarColors.ice.withValues(alpha: 0.30)
                                  : LunarColors.border,
                            ),
                          ),
                          child: Icon(
                            CupertinoIcons.cube_box,
                            size: 19,
                            color: user.vaultCount > 0
                                ? LunarColors.ice
                                : LunarColors.textMuted,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Seif /claim',
                                style: LunarTheme.display(
                                  size: 15,
                                  weight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 1),
                              Text(
                                user.vaultCount > 0
                                    ? '${user.vaultCount} ${user.vaultCount == 1 ? 'item gata' : 'iteme gata'} de livrare în joc'
                                    : 'Cumpărăturile intră direct în seif.',
                                style: LunarTheme.body(
                                  size: 12,
                                  color: LunarColors.textMuted,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        LunarPill(
                          label: user.vaultCount > 0
                              ? 'Deschide (${user.vaultCount})'
                              : 'Seif',
                          backgroundColor: user.vaultCount > 0
                              ? LunarColors.textPrimary
                              : LunarColors.elevated,
                          borderColor: user.vaultCount > 0
                              ? Colors.transparent
                              : LunarColors.borderStrong,
                          textColor: user.vaultCount > 0
                              ? LunarColors.base
                              : LunarColors.textPrimary,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 6,
                          ),
                          fontSize: 11.5,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  SizedBox(
                    height: 36,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      physics: const BouncingScrollPhysics(),
                      itemCount: filters.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 7),
                      itemBuilder: (_, index) {
                        final (id, label) = filters[index];
                        final active = _filter == id;
                        return GestureDetector(
                          onTap: () {
                            HapticFeedback.selectionClick();
                            setState(() => _filter = id);
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: active
                                  ? LunarColors.textPrimary
                                  : LunarColors.surface,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: active
                                    ? Colors.transparent
                                    : LunarColors.border,
                              ),
                            ),
                            child: Text(
                              label,
                              style: LunarTheme.body(
                                size: 12.5,
                                weight: FontWeight.w600,
                                color: active
                                    ? LunarColors.base
                                    : LunarColors.textMuted,
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 12),
                  LunarInput(
                    controller: _searchController,
                    placeholder: 'Caută item sau vânzător...',
                    prefixIcon: CupertinoIcons.search,
                    backgroundColor: LunarColors.surface,
                    onChanged: (_) => setState(() {}),
                    suffix: _searchController.text.isNotEmpty
                        ? GestureDetector(
                            onTap: () {
                              _searchController.clear();
                              setState(() {});
                            },
                            child: const Icon(
                              CupertinoIcons.xmark_circle_fill,
                              size: 16,
                              color: LunarColors.textSubtle,
                            ),
                          )
                        : null,
                  ),
                  const SizedBox(height: 16),
                  if (_loading)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 52),
                      child: Center(
                        child: CupertinoActivityIndicator(color: LunarColors.ice),
                      ),
                    )
                  else if (_error != null)
                    LunarCard(
                      padding: const EdgeInsets.all(22),
                      child: Column(
                        children: [
                          Text(
                            _error!,
                            textAlign: TextAlign.center,
                            style: LunarTheme.body(
                              size: 13,
                              color: LunarColors.danger,
                            ),
                          ),
                          const SizedBox(height: 14),
                          LunarButton(
                            label: 'Reîncearcă',
                            variant: LunarButtonVariant.secondary,
                            onPressed: _loadMarket,
                          ),
                        ],
                      ),
                    )
                  else if (filtered.isEmpty)
                    LunarCard(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 20,
                        vertical: 38,
                      ),
                      child: Center(
                        child: Text(
                          'Niciun item nu corespunde filtrului.',
                          style: LunarTheme.body(
                            size: 13,
                            color: LunarColors.textMuted,
                          ),
                        ),
                      ),
                    )
                  else
                    for (final item in filtered) ...[
                      Builder(
                        builder: (context) {
                          final rarity = RarityStyle.of(item.rarity);
                          final affordable = user.coins >= item.price;
                          final isBuying = _buyingId == item.id;
                          return LunarCard(
                            padding: const EdgeInsets.all(15),
                            radius: 16,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Container(
                                      width: 40,
                                      height: 40,
                                      decoration: BoxDecoration(
                                        color: LunarColors.base,
                                        borderRadius: BorderRadius.circular(11),
                                        border: Border.all(
                                          color: LunarColors.border,
                                        ),
                                      ),
                                      child: Icon(
                                        _categoryIcon(item.category),
                                        size: 18,
                                        color: item.category == 'relics'
                                            ? LunarColors.iceLight
                                            : LunarColors.textMuted,
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            item.name,
                                            style: LunarTheme.display(
                                              size: 15.5,
                                              weight: FontWeight.w600,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            'Vânzător: ${item.seller}',
                                            style: LunarTheme.body(
                                              size: 12,
                                              color: LunarColors.textSubtle,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.end,
                                      children: [
                                        Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Container(
                                              width: 6,
                                              height: 6,
                                              decoration: BoxDecoration(
                                                color: rarity.dotColor,
                                                shape: BoxShape.circle,
                                              ),
                                            ),
                                            const SizedBox(width: 5),
                                            Text(
                                              rarity.label,
                                              style: LunarTheme.body(
                                                size: 11,
                                                weight: FontWeight.w500,
                                                color: rarity.textColor,
                                              ),
                                            ),
                                          ],
                                        ),
                                        if (item.isPlayerListing) ...[
                                          const SizedBox(height: 5),
                                          const LunarPill(
                                            label: 'Jucător',
                                            fontSize: 9.5,
                                            padding: EdgeInsets.symmetric(
                                              horizontal: 6,
                                              vertical: 2,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 14),
                                Divider(height: 1, color: LunarColors.divider),
                                const SizedBox(height: 12),
                                Row(
                                  children: [
                                    const Icon(
                                      CupertinoIcons.circle_fill,
                                      size: 9,
                                      color: LunarColors.ice,
                                    ),
                                    const SizedBox(width: 7),
                                    Text(
                                      formatNumber(item.price),
                                      style: LunarTheme.mono(
                                        size: 14,
                                        weight: FontWeight.w600,
                                      ),
                                    ),
                                    Text(
                                      ' coins',
                                      style: LunarTheme.body(
                                        size: 12,
                                        color: LunarColors.textSubtle,
                                      ),
                                    ),
                                    const Spacer(),
                                    LunarButton(
                                      label: affordable
                                          ? 'Cumpără'
                                          : 'Insuficient',
                                      variant: affordable
                                          ? LunarButtonVariant.primary
                                          : LunarButtonVariant.secondary,
                                      loading: isBuying,
                                      height: 35,
                                      fontSize: 12,
                                      onPressed: affordable
                                          ? () => _buyItem(item, user)
                                          : null,
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                      const SizedBox(height: 10),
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

class _VaultSheet extends ConsumerStatefulWidget {
  const _VaultSheet();

  @override
  ConsumerState<_VaultSheet> createState() => _VaultSheetState();
}

class _VaultSheetState extends ConsumerState<_VaultSheet> {
  List<VaultItem> _items = const [];
  bool _loading = true;
  bool _claiming = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadVault();
  }

  Future<void> _loadVault() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final items = await ref.read(apiProvider).vault();
      if (!mounted) return;
      setState(() {
        _items = items;
        _loading = false;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = extractError(err);
      });
    }
  }

  Future<void> _claimAll() async {
    if (_claiming || _items.isEmpty) return;
    setState(() => _claiming = true);
    try {
      final result = await ref.read(apiProvider).claimVault();
      ref.read(authProvider.notifier).updateUser(result.user);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      setState(() => _items = const []);
      Navigator.of(context).pop();
      showLunarToast(
        context,
        '${result.claimed} ${result.claimed == 1 ? 'item revendicat' : 'iteme revendicate'} (/claim).',
      );
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _claiming = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomPadding = MediaQuery.of(context).padding.bottom;
    return Container(
      decoration: BoxDecoration(
        color: LunarColors.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
        border: Border(
          top: BorderSide(color: LunarColors.borderStrong, width: 1),
        ),
      ),
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.72,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(height: 10),
          Container(
            width: 38,
            height: 4,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.16),
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 12, 14),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      RichText(
                        text: TextSpan(
                          children: [
                            TextSpan(
                              text: 'Seif ',
                              style: LunarTheme.display(
                                size: 19,
                                weight: FontWeight.w700,
                              ),
                            ),
                            TextSpan(
                              text: '/claim',
                              style: LunarTheme.mono(
                                size: 14,
                                color: LunarColors.iceLight,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Ridică itemele cumpărate direct în joc.',
                        style: LunarTheme.body(
                          size: 12,
                          color: LunarColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
                CupertinoButton(
                  padding: const EdgeInsets.all(8),
                  onPressed: () => Navigator.of(context).pop(),
                  child: const Icon(
                    CupertinoIcons.xmark_circle_fill,
                    size: 22,
                    color: LunarColors.textSubtle,
                  ),
                ),
              ],
            ),
          ),
          Divider(height: 1, color: LunarColors.divider),
          Flexible(
            child: _loading
                ? const Padding(
                    padding: EdgeInsets.symmetric(vertical: 48),
                    child: CupertinoActivityIndicator(color: LunarColors.ice),
                  )
                : _error != null
                    ? Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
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
                              onPressed: _loadVault,
                            ),
                          ],
                        ),
                      )
                    : _items.isEmpty
                        ? Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 24,
                              vertical: 44,
                            ),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  CupertinoIcons.cube_box,
                                  size: 28,
                                  color: LunarColors.textSubtle,
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  'Seiful este gol.',
                                  style: LunarTheme.body(
                                    size: 14,
                                    weight: FontWeight.w500,
                                    color: LunarColors.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'Tot ce cumperi din piață va apărea imediat aici.',
                                  textAlign: TextAlign.center,
                                  style: LunarTheme.body(
                                    size: 12,
                                    color: LunarColors.textSubtle,
                                  ),
                                ),
                              ],
                            ),
                          )
                        : ListView.separated(
                            shrinkWrap: true,
                            physics: const BouncingScrollPhysics(),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 20,
                              vertical: 8,
                            ),
                            itemCount: _items.length,
                            separatorBuilder: (_, __) =>
                                Divider(height: 1, color: LunarColors.divider),
                            itemBuilder: (_, index) {
                              final entry = _items[index];
                              final rarity = RarityStyle.of(entry.rarity);
                              return Padding(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 12),
                                child: Row(
                                  children: [
                                    Container(
                                      width: 7,
                                      height: 7,
                                      decoration: BoxDecoration(
                                        color: rarity.dotColor,
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                    const SizedBox(width: 11),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            entry.itemName,
                                            style: LunarTheme.body(
                                              size: 14,
                                              weight: FontWeight.w500,
                                              color: LunarColors.textPrimary,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            '${rarity.label} · ${formatRelativeTime(entry.createdAt)}',
                                            style: LunarTheme.body(
                                              size: 11.5,
                                              color: LunarColors.textSubtle,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 9,
                                        vertical: 5,
                                      ),
                                      decoration: BoxDecoration(
                                        color: LunarColors.base,
                                        borderRadius: BorderRadius.circular(8),
                                        border: Border.all(
                                          color: LunarColors.border,
                                        ),
                                      ),
                                      child: Text(
                                        '×${entry.quantity}',
                                        style: LunarTheme.mono(
                                          size: 12,
                                          weight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
          ),
          Divider(height: 1, color: LunarColors.divider),
          Padding(
            padding: EdgeInsets.fromLTRB(20, 14, 20, 16 + bottomPadding),
            child: LunarButton(
              label: 'Revendică tot (/claim)',
              icon: CupertinoIcons.checkmark_alt,
              variant: LunarButtonVariant.accent,
              loading: _claiming,
              expand: true,
              height: 46,
              fontSize: 13.5,
              onPressed: _items.isEmpty ? null : _claimAll,
            ),
          ),
        ],
      ),
    );
  }
}
