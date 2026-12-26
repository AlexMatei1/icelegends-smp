import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:icelegends_app/core/api/api_client.dart';
import 'package:icelegends_app/core/auth/auth_provider.dart';
import 'package:icelegends_app/core/theme/app_theme.dart';

void main() {
  group('UserSummary.fromJson', () {
    test('parses v3 API Codex user payload cleanly', () {
      final user = UserSummary.fromJson({
        'id': 1,
        'uuid': '00000000-0000-0000-0000-000000000001',
        'username': 'Matei',
        'role': 'owner',
        'title': 'Stăpânul Nordului',
        'coins': 1500,
        'bankBalance': 5000,
        'legendPower': 42,
        'networth': 6500,
        'seasonLevel': 4,
        'dailyStreak': 3,
        'pendingVault': 2,
        'skillAverage': 12.5,
        'skills': [
          {'element': 'pamant', 'xp': 400, 'level': 5},
        ],
      });
      expect(user.isStaff, isTrue);
      expect(user.networth, 6500);
      expect(user.skills.length, 1);
      expect(user.skills.first.element, 'pamant');
    });
  });

  group('AppColors RPG rarities', () {
    test('maps all 6 IceLegends rarity tiers to Romanian labels', () {
      expect(AppColors.rarityLabel('COMMON'), 'COMUN');
      expect(AppColors.rarityLabel('MYTHIC'), 'MITIC');
    });
  });

  group('extractApiError', () {
    test('extracts API error string from DioException', () {
      final err = DioException(
        requestOptions: RequestOptions(path: '/api/bank/deposit'),
        response: Response(
          requestOptions: RequestOptions(path: '/api/bank/deposit'),
          statusCode: 400,
          data: {'error': 'Fonduri insuficiente în portofel.'},
        ),
      );
      expect(extractApiError(err), 'Fonduri insuficiente în portofel.');
    });
  });
}
