import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/auth_provider.dart';
import '../core/theme.dart';

enum _RpgSection { classes, collections, dungeons }

class RpgScreen extends ConsumerStatefulWidget {
  const RpgScreen({super.key});

  @override
  ConsumerState<RpgScreen> createState() => _RpgScreenState();
}

class _RpgScreenState extends ConsumerState<RpgScreen> {
  _RpgSection _section = _RpgSection.classes;
  String _selectedClassId = 'warden';
  RpgProfile? _profile;
  bool _loading = true;
  String? _syncError;

  bool _changingClass = false;
  String? _upgradingAbilityId;
  String? _enteringDungeonId;

  @override
  void initState() {
    super.initState();
    final userClass = ref.read(authProvider).valueOrNull?.rpgClass;
    if (RpgCatalog.byId(userClass) != null) {
      _selectedClassId = userClass!.toLowerCase();
    }
    _loadProfile();
  }

  Future<void> _loadProfile({bool silent = false}) async {
    if (!silent && mounted) {
      setState(() {
        _loading = true;
        _syncError = null;
      });
    }

    try {
      final profile = await ref.read(apiProvider).rpgProfile();
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _loading = false;
        _syncError = null;
        if (RpgCatalog.byId(profile.rpgClass) != null) {
          _selectedClassId = profile.rpgClass!.toLowerCase();
        }
      });
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _syncError = extractError(
          err,
          fallback: 'Sincronizarea RPG live nu este disponibilă momentan.',
        );
      });
    }
  }

  Future<void> _handleRefresh() async {
    HapticFeedback.lightImpact();
    await Future.wait([
      _loadProfile(silent: true),
      ref.read(authProvider.notifier).refreshMe(),
    ]);
  }

  Future<void> _selectClass(String classId) async {
    if (_changingClass) return;
    setState(() => _changingClass = true);
    try {
      final updatedUser = await ref.read(apiProvider).selectRpgClass(classId);
      if (updatedUser != null) {
        ref.read(authProvider.notifier).updateUser(updatedUser);
      } else {
        await ref.read(authProvider.notifier).refreshMe();
      }
      await _loadProfile(silent: true);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      final cls = RpgCatalog.byId(classId);
      showLunarToast(context, 'Clasa activă: ${cls?.name ?? classId}.');
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _changingClass = false);
    }
  }

  Future<void> _upgradeAbility(RpgAbility ability) async {
    if (_upgradingAbilityId != null) return;
    setState(() => _upgradingAbilityId = ability.id);
    try {
      final updatedUser =
          await ref.read(apiProvider).upgradeAbility(ability.id);
      if (updatedUser != null) {
        ref.read(authProvider.notifier).updateUser(updatedUser);
      } else {
        await ref.read(authProvider.notifier).refreshMe();
      }
      await _loadProfile(silent: true);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      showLunarToast(context, '${ability.name} a fost îmbunătățită.');
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _upgradingAbilityId = null);
    }
  }

  Future<void> _enterDungeon(RpgDungeon dungeon) async {
    if (_enteringDungeonId != null) return;
    setState(() => _enteringDungeonId = dungeon.id);
    try {
      final result = await ref.read(apiProvider).enterDungeon(dungeon.id);
      if (result.user != null) {
        ref.read(authProvider.notifier).updateUser(result.user!);
      } else {
        await ref.read(authProvider.notifier).refreshMe();
      }
      await _loadProfile(silent: true);
      HapticFeedback.mediumImpact();
      if (!mounted) return;
      await showCupertinoDialog<void>(
        context: context,
        builder: (ctx) => CupertinoAlertDialog(
          title: Text(dungeon.name),
          content: Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              [
                result.message,
                if (result.grade != null) 'Scor: ${result.grade}',
                if (result.reward != null && result.reward!.isNotEmpty)
                  'Loot: ${result.reward}',
              ].join('\n'),
            ),
          ),
          actions: [
            CupertinoDialogAction(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Închide'),
            ),
          ],
        ),
      );
    } catch (err) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      showLunarToast(context, extractError(err), isError: true);
    } finally {
      if (mounted) setState(() => _enteringDungeonId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).valueOrNull;
    final activeClassId = _profile?.rpgClass ?? user?.rpgClass;
    final activeClassDef = RpgCatalog.byId(activeClassId);
    final skillPoints = _profile?.skillPoints ?? user?.skillPoints ?? 0;
    final stats = _profile?.stats ??
        RpgStats(
          health: 100 + (user?.level ?? 1) * 45,
          defense: 20 + (user?.level ?? 1) * 8,
          strength: 15 + (user?.level ?? 1) * 7,
          critChance: 15 + (user?.level ?? 1),
          critDamage: 50 + (user?.level ?? 1) * 4,
          intelligence: 100 + (user?.level ?? 1) * 14,
          speed: 100 + (user?.level ?? 1) * 2,
        );
    final ranks = _profile?.abilityRanks ?? const <String, int>{};
    final collections = _profile?.collections ?? RpgCatalog.collections;
    final dungeons = _profile?.dungeons ?? RpgCatalog.dungeons;

    final inspectedClass =
        (RpgCatalog.byId(_selectedClassId) ?? RpgCatalog.classes.first)
            .withRanks(ranks);

    return Scaffold(
      backgroundColor: LunarColors.base,
      body: SafeArea(
        bottom: false,
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(
            parent: AlwaysScrollableScrollPhysics(),
          ),
          slivers: [
            CupertinoSliverRefreshControl(onRefresh: _handleRefresh),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              sliver: SliverList.list(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'RPG Progression',
                              style: LunarTheme.display(
                                size: 22,
                                weight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              activeClassDef != null
                                  ? '${activeClassDef.name} · Lv. ${user?.level ?? 1}'
                                  : 'Nicio clasă aleasă · Lv. ${user?.level ?? 1}',
                              style: LunarTheme.body(
                                size: 12.5,
                                color: LunarColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      LunarPill(
                        label: '$skillPoints SP',
                        useMono: true,
                        backgroundColor: LunarColors.ice.withValues(alpha: 0.12),
                        borderColor: LunarColors.ice.withValues(alpha: 0.30),
                        textColor: LunarColors.iceLight,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 11,
                          vertical: 6,
                        ),
                        fontSize: 12,
                      ),
                    ],
                  ),
                  if (_syncError != null) ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: LunarColors.surface,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: LunarColors.warning.withValues(alpha: 0.25),
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            CupertinoIcons.info_circle,
                            size: 16,
                            color: LunarColors.warning,
                          ),
                          const SizedBox(width: 9),
                          Expanded(
                            child: Text(
                              'Blueprint activ · $_syncError',
                              style: LunarTheme.body(
                                size: 12,
                                color: LunarColors.textMuted,
                                height: 1.35,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 14),
                  _StatsGrid(stats: stats),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: CupertinoSlidingSegmentedControl<_RpgSection>(
                      backgroundColor: LunarColors.surface,
                      thumbColor: LunarColors.elevated,
                      groupValue: _section,
                      padding: const EdgeInsets.all(4),
                      children: {
                        _RpgSection.classes: _SegmentLabel(
                          text: 'Clase',
                          active: _section == _RpgSection.classes,
                        ),
                        _RpgSection.collections: _SegmentLabel(
                          text: 'Colecții',
                          active: _section == _RpgSection.collections,
                        ),
                        _RpgSection.dungeons: _SegmentLabel(
                          text: 'Dungeons',
                          active: _section == _RpgSection.dungeons,
                        ),
                      },
                      onValueChanged: (value) {
                        if (value == null) return;
                        HapticFeedback.selectionClick();
                        setState(() => _section = value);
                      },
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (_loading && _profile == null)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 48),
                      child: Center(
                        child: CupertinoActivityIndicator(color: LunarColors.ice),
                      ),
                    )
                  else
                    switch (_section) {
                      _RpgSection.classes => _ClassesSection(
                          activeClassId: activeClassId,
                          inspectedClass: inspectedClass,
                          skillPoints: skillPoints,
                          changingClass: _changingClass,
                          upgradingAbilityId: _upgradingAbilityId,
                          onInspectClass: (id) {
                            HapticFeedback.selectionClick();
                            setState(() => _selectedClassId = id);
                          },
                          onSelectClass: _selectClass,
                          onUpgradeAbility: _upgradeAbility,
                        ),
                      _RpgSection.collections => _CollectionsSection(
                          collections: collections,
                        ),
                      _RpgSection.dungeons => _DungeonsSection(
                          dungeons: dungeons,
                          userLevel: user?.level ?? 1,
                          enteringDungeonId: _enteringDungeonId,
                          onEnter: _enterDungeon,
                        ),
                    },
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SegmentLabel extends StatelessWidget {
  const _SegmentLabel({required this.text, required this.active});

  final String text;
  final bool active;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 7),
      child: Text(
        text,
        style: LunarTheme.body(
          size: 12.5,
          weight: FontWeight.w600,
          color: active ? LunarColors.textPrimary : LunarColors.textMuted,
        ),
      ),
    );
  }
}

class _StatsGrid extends StatelessWidget {
  const _StatsGrid({required this.stats});

  final RpgStats stats;

  @override
  Widget build(BuildContext context) {
    final entries = [
      ('Health', formatNumber(stats.health), CupertinoIcons.heart_fill, const Color(0xFFF87171)),
      ('Defense', formatNumber(stats.defense), CupertinoIcons.shield_fill, const Color(0xFF94A3B8)),
      ('Strength', formatNumber(stats.strength), CupertinoIcons.bolt_fill, const Color(0xFFFBBF24)),
      ('Crit', '${stats.critChance}% · +${stats.critDamage}%', CupertinoIcons.scope, const Color(0xFFC084FC)),
      ('Mana', formatNumber(stats.intelligence), CupertinoIcons.sparkles, LunarColors.ice),
      ('Speed', formatNumber(stats.speed), CupertinoIcons.wind, LunarColors.online),
    ];

    return LunarCard(
      padding: const EdgeInsets.all(14),
      radius: 16,
      child: GridView.builder(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        itemCount: entries.length,
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 3,
          crossAxisSpacing: 8,
          mainAxisSpacing: 8,
          childAspectRatio: 1.55,
        ),
        itemBuilder: (_, index) {
          final (label, value, icon, color) = entries[index];
          return Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: LunarColors.base,
              borderRadius: BorderRadius.circular(11),
              border: Border.all(color: LunarColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Row(
                  children: [
                    Icon(icon, size: 11, color: color),
                    const SizedBox(width: 5),
                    Expanded(
                      child: Text(
                        label,
                        overflow: TextOverflow.ellipsis,
                        style: LunarTheme.body(
                          size: 10.5,
                          color: LunarColors.textSubtle,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  value,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: LunarTheme.mono(
                    size: label == 'Crit' ? 10.5 : 13,
                    weight: FontWeight.w600,
                    color: LunarColors.textPrimary,
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _ClassesSection extends StatelessWidget {
  const _ClassesSection({
    required this.activeClassId,
    required this.inspectedClass,
    required this.skillPoints,
    required this.changingClass,
    required this.upgradingAbilityId,
    required this.onInspectClass,
    required this.onSelectClass,
    required this.onUpgradeAbility,
  });

  final String? activeClassId;
  final RpgClassDef inspectedClass;
  final int skillPoints;
  final bool changingClass;
  final String? upgradingAbilityId;
  final ValueChanged<String> onInspectClass;
  final ValueChanged<String> onSelectClass;
  final ValueChanged<RpgAbility> onUpgradeAbility;

  IconData _classIcon(String id) {
    return switch (id) {
      'warden' => CupertinoIcons.shield_lefthalf_fill,
      'berserker' => CupertinoIcons.flame_fill,
      'mage' => CupertinoIcons.snow,
      'ranger' => CupertinoIcons.scope,
      'alchemist' => CupertinoIcons.lab_flask_solid,
      _ => CupertinoIcons.star_fill,
    };
  }

  @override
  Widget build(BuildContext context) {
    final isCurrentActive =
        activeClassId?.toLowerCase() == inspectedClass.id.toLowerCase();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          height: 82,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const BouncingScrollPhysics(),
            itemCount: RpgCatalog.classes.length,
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (_, index) {
              final cls = RpgCatalog.classes[index];
              final selected = cls.id == inspectedClass.id;
              final equipped = activeClassId?.toLowerCase() == cls.id;
              return GestureDetector(
                onTap: () => onInspectClass(cls.id),
                child: Container(
                  width: 136,
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: selected
                        ? LunarColors.elevated
                        : LunarColors.surface,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: selected
                          ? LunarColors.ice.withValues(alpha: 0.45)
                          : LunarColors.border,
                      width: 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Icon(
                            _classIcon(cls.id),
                            size: 16,
                            color: selected
                                ? LunarColors.ice
                                : LunarColors.textMuted,
                          ),
                          const Spacer(),
                          if (equipped)
                            Container(
                              width: 7,
                              height: 7,
                              decoration: const BoxDecoration(
                                color: LunarColors.online,
                                shape: BoxShape.circle,
                              ),
                            ),
                        ],
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            cls.name.split(' ').last,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: LunarTheme.display(
                              size: 14,
                              weight: FontWeight.w600,
                            ),
                          ),
                          Text(
                            cls.role.split(' / ').first,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: LunarTheme.body(
                              size: 10.5,
                              color: LunarColors.textSubtle,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 14),
        LunarCard(
          padding: const EdgeInsets.all(18),
          radius: 18,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: LunarColors.ice.withValues(alpha: 0.10),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: LunarColors.ice.withValues(alpha: 0.25),
                      ),
                    ),
                    child: Icon(
                      _classIcon(inspectedClass.id),
                      size: 20,
                      color: LunarColors.ice,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          inspectedClass.name,
                          style: LunarTheme.display(
                            size: 18,
                            weight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          inspectedClass.role,
                          style: LunarTheme.body(
                            size: 12,
                            color: LunarColors.iceLight,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (isCurrentActive)
                    LunarPill(
                      label: 'Activă',
                      dotColor: LunarColors.online,
                      textColor: LunarColors.textPrimary,
                      backgroundColor:
                          LunarColors.online.withValues(alpha: 0.12),
                      borderColor: LunarColors.online.withValues(alpha: 0.28),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                inspectedClass.summary,
                style: LunarTheme.body(
                  size: 13,
                  color: LunarColors.textMuted,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 14),
              LunarButton(
                label: isCurrentActive ? 'Clasă echipată' : 'Alege această clasă',
                icon: isCurrentActive
                    ? CupertinoIcons.checkmark_circle
                    : CupertinoIcons.arrow_right_circle,
                variant: isCurrentActive
                    ? LunarButtonVariant.secondary
                    : LunarButtonVariant.primary,
                loading: changingClass,
                expand: true,
                onPressed: isCurrentActive
                    ? null
                    : () => onSelectClass(inspectedClass.id),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Text(
          'Abilități (${inspectedClass.abilities.length})',
          style: LunarTheme.display(size: 15, weight: FontWeight.w600),
        ),
        const SizedBox(height: 10),
        for (final ability in inspectedClass.abilities) ...[
          LunarCard(
            padding: const EdgeInsets.all(15),
            radius: 15,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Row(
                        children: [
                          Flexible(
                            child: Text(
                              ability.name,
                              overflow: TextOverflow.ellipsis,
                              style: LunarTheme.display(
                                size: 15,
                                weight: FontWeight.w600,
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          LunarPill(
                            label: ability.kind,
                            textColor: ability.isPassive
                                ? LunarColors.epic
                                : LunarColors.iceLight,
                            backgroundColor: ability.isPassive
                                ? LunarColors.epic.withValues(alpha: 0.12)
                                : LunarColors.ice.withValues(alpha: 0.10),
                            borderColor: ability.isPassive
                                ? LunarColors.epic.withValues(alpha: 0.25)
                                : LunarColors.ice.withValues(alpha: 0.22),
                            fontSize: 10,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 2,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Text(
                      'R${ability.rank}/${ability.maxRank}',
                      style: LunarTheme.mono(
                        size: 11.5,
                        color: LunarColors.textMuted,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 7),
                Text(
                  ability.description,
                  style: LunarTheme.body(
                    size: 12.5,
                    color: LunarColors.textMuted,
                    height: 1.38,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Row(
                        children: List.generate(ability.maxRank, (i) {
                          final filled = i < ability.rank;
                          return Expanded(
                            child: Container(
                              height: 5,
                              margin: EdgeInsets.only(
                                right: i == ability.maxRank - 1 ? 0 : 4,
                              ),
                              decoration: BoxDecoration(
                                color: filled
                                    ? LunarColors.ice
                                    : LunarColors.base,
                                borderRadius: BorderRadius.circular(999),
                                border: filled
                                    ? null
                                    : Border.all(color: LunarColors.border),
                              ),
                            ),
                          );
                        }),
                      ),
                    ),
                    const SizedBox(width: 12),
                    LunarButton(
                      label: ability.isMaxRank ? 'MAX' : 'Upgrade (1 SP)',
                      variant: (!ability.isMaxRank &&
                              isCurrentActive &&
                              skillPoints > 0)
                          ? LunarButtonVariant.iceTint
                          : LunarButtonVariant.secondary,
                      loading: upgradingAbilityId == ability.id,
                      height: 32,
                      fontSize: 11.5,
                      onPressed: (ability.isMaxRank ||
                              !isCurrentActive ||
                              skillPoints <= 0)
                          ? null
                          : () => onUpgradeAbility(ability),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _CollectionsSection extends StatelessWidget {
  const _CollectionsSection({required this.collections});

  final List<RpgCollection> collections;

  IconData _iconFor(String id) {
    return switch (id.toLowerCase()) {
      'mining' => CupertinoIcons.hammer_fill,
      'combat' => CupertinoIcons.bolt_fill,
      'farming' => CupertinoIcons.leaf_arrow_circlepath,
      'exploration' => CupertinoIcons.compass_fill,
      'relics' => CupertinoIcons.snow,
      _ => CupertinoIcons.cube_fill,
    };
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final entry in collections) ...[
          LunarCard(
            padding: const EdgeInsets.all(16),
            radius: 16,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                        color: LunarColors.base,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: LunarColors.border),
                      ),
                      child: Icon(
                        _iconFor(entry.id),
                        size: 17,
                        color: LunarColors.iceLight,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            entry.name,
                            style: LunarTheme.display(
                              size: 15.5,
                              weight: FontWeight.w600,
                            ),
                          ),
                          Text(
                            entry.bonus,
                            style: LunarTheme.body(
                              size: 11.5,
                              color: LunarColors.textSubtle,
                            ),
                          ),
                        ],
                      ),
                    ),
                    LunarPill(
                      label: 'Lv. ${entry.level}/${entry.maxLevel}',
                      useMono: true,
                      textColor: LunarColors.textPrimary,
                      fontSize: 10.5,
                    ),
                  ],
                ),
                const SizedBox(height: 13),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Progres',
                      style: LunarTheme.body(
                        size: 11.5,
                        color: LunarColors.textMuted,
                      ),
                    ),
                    Text(
                      '${formatNumber(entry.current)} / ${formatNumber(entry.target)}',
                      style: LunarTheme.mono(
                        size: 11.5,
                        color: LunarColors.textMuted,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: Container(
                    height: 6,
                    color: LunarColors.base,
                    alignment: Alignment.centerLeft,
                    child: FractionallySizedBox(
                      widthFactor: entry.progress.clamp(0.03, 1.0),
                      child: Container(
                        decoration: BoxDecoration(
                          color: LunarColors.ice,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _DungeonsSection extends StatelessWidget {
  const _DungeonsSection({
    required this.dungeons,
    required this.userLevel,
    required this.enteringDungeonId,
    required this.onEnter,
  });

  final List<RpgDungeon> dungeons;
  final int userLevel;
  final String? enteringDungeonId;
  final ValueChanged<RpgDungeon> onEnter;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final dungeon in dungeons) ...[
          Builder(
            builder: (context) {
              final unlocked = userLevel >= dungeon.minLevel;
              final isBoss = dungeon.tier.toLowerCase().contains('boss');
              return LunarCard(
                padding: const EdgeInsets.all(17),
                radius: 17,
                borderColor: isBoss
                    ? LunarColors.warning.withValues(alpha: 0.25)
                    : LunarColors.border,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        LunarPill(
                          label: dungeon.tier,
                          textColor: isBoss
                              ? const Color(0xFFFCD34D)
                              : LunarColors.iceLight,
                          backgroundColor: isBoss
                              ? LunarColors.warning.withValues(alpha: 0.12)
                              : LunarColors.ice.withValues(alpha: 0.10),
                          borderColor: isBoss
                              ? LunarColors.warning.withValues(alpha: 0.28)
                              : LunarColors.ice.withValues(alpha: 0.22),
                          fontSize: 10.5,
                        ),
                        const SizedBox(width: 8),
                        LunarPill(
                          label: 'Lv. ${dungeon.minLevel}+',
                          useMono: true,
                          textColor: unlocked
                              ? LunarColors.textMuted
                              : LunarColors.danger,
                          fontSize: 10.5,
                        ),
                        const Spacer(),
                        if (dungeon.bestGrade != null)
                          LunarPill(
                            label: dungeon.bestGrade!,
                            useMono: true,
                            textColor: LunarColors.online,
                            backgroundColor:
                                LunarColors.online.withValues(alpha: 0.12),
                            borderColor:
                                LunarColors.online.withValues(alpha: 0.28),
                            fontSize: 10.5,
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(
                      dungeon.name,
                      style: LunarTheme.display(
                        size: 17,
                        weight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Boss: ${dungeon.boss} · Party ${dungeon.partySize}',
                      style: LunarTheme.body(
                        size: 12.5,
                        color: LunarColors.textMuted,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Recompensă: ${dungeon.reward}',
                      style: LunarTheme.body(
                        size: 12,
                        color: LunarColors.textSubtle,
                      ),
                    ),
                    const SizedBox(height: 14),
                    LunarButton(
                      label: unlocked
                          ? 'Intră în Dungeon'
                          : 'Necesită Nivel ${dungeon.minLevel}',
                      icon: unlocked
                          ? CupertinoIcons.play_fill
                          : CupertinoIcons.lock,
                      variant: unlocked
                          ? LunarButtonVariant.primary
                          : LunarButtonVariant.secondary,
                      loading: enteringDungeonId == dungeon.id,
                      expand: true,
                      height: 40,
                      fontSize: 12.5,
                      onPressed: () => onEnter(dungeon),
                    ),
                  ],
                ),
              );
            },
          ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}
