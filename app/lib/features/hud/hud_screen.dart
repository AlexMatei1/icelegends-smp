import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import '../../core/api/api_client.dart';
import '../../core/auth/auth_provider.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets/ice_widgets.dart';

class HudScreen extends ConsumerWidget {
  const HudScreen({super.key});

  Future<void> _claimDaily(BuildContext context, WidgetRef ref) async {
    try {
      final res = await api.dio.post('/api/courier/daily');
      final d = res.data as Map<String, dynamic>;
      await ref.read(authProvider.notifier).refresh();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Curierul Nordului: +${d['rewardCoins']} coins (Streak ${d['streak']})!')),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(extractApiError(e)), backgroundColor: AppColors.red),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).valueOrNull;
    if (user == null) return const SizedBox.shrink();

    return Scaffold(
      appBar: AppBar(
        title: const Text('SECOND-SCREEN HUD'),
        actions: [
          IconButton(
            icon: const Icon(CupertinoIcons.refresh, color: AppColors.ice),
            onPressed: () => ref.read(authProvider.notifier).refresh(),
          ),
          IconButton(
            icon: const Icon(CupertinoIcons.square_arrow_right, color: AppColors.textMuted),
            onPressed: () => ref.read(authProvider.notifier).logout(),
          ),
        ],
      ),
      body: IceBackground(
        child: RefreshIndicator(
          onRefresh: () => ref.read(authProvider.notifier).refresh(),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Codex Hero Card
              IceCard(
                child: Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: CachedNetworkImage(
                        imageUrl: 'https://crafatar.com/avatars/${user.uuid}?size=64&overlay',
                        width: 56,
                        height: 56,
                        errorWidget: (_, __, ___) => Container(
                          width: 56,
                          height: 56,
                          color: AppColors.surfaceAlt,
                          child: const Icon(CupertinoIcons.person_fill, color: AppColors.ice),
                        ),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            user.username,
                            style: GoogleFonts.exo2(fontSize: 20, fontWeight: FontWeight.w800),
                          ),
                          Text(
                            '${user.title} · Permis Lv.${user.seasonLevel}',
                            style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: AppColors.ice.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        user.role.toUpperCase(),
                        style: const TextStyle(color: AppColors.ice, fontSize: 10, fontWeight: FontWeight.w800),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // KPI Grid
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
                childAspectRatio: 1.8,
                children: [
                  _StatBox('PUTEREA LEGENDEI', '${user.legendPower}', AppColors.ice),
                  _StatBox('AVERE (NETWORTH)', '${user.networth} c', AppColors.gold),
                  _StatBox('PORTOFEL', '${user.coins} c', AppColors.green),
                  _StatBox('BANCĂ / SEIF', '${user.bankBalance}c · ${user.pendingVault}📦', AppColors.iceBlue),
                ],
              ),
              const SizedBox(height: 14),

              // Daily Courier Action
              SizedBox(
                width: double.infinity,
                child: CupertinoButton(
                  color: AppColors.ice,
                  borderRadius: BorderRadius.circular(14),
                  onPressed: () => _claimDaily(context, ref),
                  child: Text(
                    '🎁 Revendică Curierul Nordului (Streak ${user.dailyStreak})',
                    style: const TextStyle(color: AppColors.bg, fontWeight: FontWeight.w800, fontSize: 14),
                  ),
                ),
              ),
              const SizedBox(height: 18),

              Text(
                'MĂIESTRIA CELOR 5 ELEMENTE',
                style: GoogleFonts.exo2(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textMuted, letterSpacing: 1.4),
              ),
              const SizedBox(height: 10),
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: user.skills.length,
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 3,
                  crossAxisSpacing: 8,
                  mainAxisSpacing: 8,
                  childAspectRatio: 1.25,
                ),
                itemBuilder: (_, i) {
                  final s = user.skills[i];
                  return IceCard(
                    padding: const EdgeInsets.all(10),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(s.element.toUpperCase(), style: const TextStyle(fontSize: 10, color: AppColors.ice, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 4),
                        Text('Lv.${s.level}', style: GoogleFonts.exo2(fontSize: 18, fontWeight: FontWeight.w800)),
                        Text('${s.xp} XP', style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
                      ],
                    ),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatBox extends StatelessWidget {
  final String label;
  final String value;
  final Color color;
  const _StatBox(this.label, this.value, this.color);

  @override
  Widget build(BuildContext context) {
    return IceCard(
      padding: const EdgeInsets.all(12),
      borderColor: color,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(label, style: const TextStyle(fontSize: 10, color: AppColors.textMuted, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          Text(value, style: GoogleFonts.exo2(fontSize: 18, fontWeight: FontWeight.w800, color: color)),
        ],
      ),
    );
  }
}
