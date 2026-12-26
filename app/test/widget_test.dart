import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:icelegends_app/core/api/api_client.dart';
import 'package:icelegends_app/core/auth/auth_provider.dart';
import 'package:icelegends_app/core/theme/app_theme.dart';

void main() {
  group('UserSummary.fromJson (V4_SPEC.md contract)', () {
    test('parses all canonical V4_SPEC.md fields accurately', () {
      final json = <String, dynamic>{
        'id': 'usr_abc123def456',
        'username': 'FrostKnight',
        'displayName': 'Cavalerul Gerului',
        'role': 'admin',
        'mcUuid': '8667ba71-b85a-4004-af54-457a9734eed7',
        'avatarUrl': 'https://cdn.icelegends.ro/avatars/frostknight.png',
        'bio': 'Explorator al Tundrei Boreale',
        'title': 'Arhonte Nord',
        'level': 14,
        'xp': 320,
        'xpNext': 1147,
        'glaci': 48500,
        'shards': 120,
        'reputation': 42,
        'clanId': 'cln_borealis01',
        'clanTag': 'ICE',
        'online': true,
        'mutedUntil': null,
        'bannedUntil': '2026-12-31T23:59:59.000Z',
        'streakDays': 7,
        'lastDailyAt': '2026-12-26T08:15:00.000Z',
        'createdAt': '2026-12-01T10:00:00.000Z',
      };

      final user = UserSummary.fromJson(json);

      expect(user.id, 'usr_abc123def456');
      expect(user.username, 'FrostKnight');
      expect(user.displayName, 'Cavalerul Gerului');
      expect(user.role, 'admin');
      expect(user.mcUuid, '8667ba71-b85a-4004-af54-457a9734eed7');
      expect(user.avatarUrl, 'https://cdn.icelegends.ro/avatars/frostknight.png');
      expect(user.bio, 'Explorator al Tundrei Boreale');
      expect(user.title, 'Arhonte Nord');
      expect(user.level, 14);
      expect(user.xp, 320);
      expect(user.xpNext, 1147);
      expect(user.glaci, 48500);
      expect(user.shards, 120);
      expect(user.reputation, 42);
      expect(user.clanId, 'cln_borealis01');
      expect(user.clanTag, 'ICE');
      expect(user.online, isTrue);
      expect(user.mutedUntil, isNull);
      expect(user.bannedUntil, '2026-12-31T23:59:59.000Z');
      expect(user.streakDays, 7);
      expect(user.lastDailyAt, '2026-12-26T08:15:00.000Z');
      expect(user.createdAt, '2026-12-01T10:00:00.000Z');

      expect(user.isStaff, isTrue);
      expect(user.isModerator, isTrue);
      expect(user.isAdmin, isTrue);
      expect(user.isOwner, isFalse);
      expect(user.xpProgress, closeTo(320 / 1147, 0.0001));
      expect(
        user.crafatarAvatarUrl,
        'https://cdn.icelegends.ro/avatars/frostknight.png',
      );
    });

    test('handles nullable fields, defaults, numeric coercion and copyWith', () {
      final user = UserSummary.fromJson(<String, dynamic>{
        'id': 'usr_001',
        'username': 'BorealPlayer',
        'role': 'player',
        'mcUuid': null,
        'avatarUrl': null,
        'level': '3',
        'xp': 50.0,
        'xpNext': 0,
        'glaci': '2500',
        'shards': 25,
        'reputation': 0,
        'clanId': null,
        'clanTag': null,
        'online': false,
        'mutedUntil': null,
        'bannedUntil': null,
        'streakDays': 0,
        'lastDailyAt': null,
        'createdAt': '2026-12-26T00:00:00.000Z',
      });

      expect(user.displayName, 'BorealPlayer');
      expect(user.level, 3);
      expect(user.xp, 50);
      expect(user.glaci, 2500);
      expect(user.xpProgress, 0.0);
      expect(user.mcUuid, isNull);
      expect(user.clanId, isNull);
      expect(user.online, isFalse);
      expect(user.isStaff, isFalse);
      expect(
        user.crafatarAvatarUrl,
        'https://crafatar.com/avatars/8667ba71b85a4004af54457a9734eed7?size=128&overlay',
      );

      final updated = user.copyWith(
        glaci: 3125,
        shards: 30,
        streakDays: 1,
        clanId: 'cln_1',
        clanTag: 'NORD',
      );
      expect(updated.glaci, 3125);
      expect(updated.shards, 30);
      expect(updated.streakDays, 1);
      expect(updated.clanId, 'cln_1');
      expect(updated.clanTag, 'NORD');

      final clearedClan = updated.copyWith(clearClan: true);
      expect(clearedClan.clanId, isNull);
      expect(clearedClan.clanTag, isNull);
    });
  });

  group('IceColors & Rarity Labels (app_theme.dart)', () {
    test('maps all 5 V4_SPEC.md rarity enums to Romanian labels & colors', () {
      expect(rarityLabel('common'), 'Comun');
      expect(rarityLabel('frost'), 'Îngheț');
      expect(rarityLabel('rare'), 'Rar');
      expect(rarityLabel('mythic'), 'Mitic');
      expect(rarityLabel('glacial'), 'Glacial');
      expect(rarityLabel('MYTHIC'), 'Mitic');
      expect(rarityLabel('unknown_tier'), 'Comun');

      expect(rarityColor('common'), IceColors.textMuted);
      expect(rarityColor('frost'), IceColors.frost);
      expect(rarityColor('rare'), IceColors.auroraViolet);
      expect(rarityColor('mythic'), IceColors.mythic);
      expect(rarityColor('glacial'), IceColors.iceCyan);
    });

    test('role ranks, labels and Glaci formatters match RBAC hierarchy', () {
      expect(roleRank('player'), 0);
      expect(roleRank('helper'), 1);
      expect(roleRank('moderator'), 2);
      expect(roleRank('admin'), 3);
      expect(roleRank('owner'), 4);

      expect(roleLabel('player'), 'JUCĂTOR');
      expect(roleLabel('moderator'), 'MOD');
      expect(roleLabel('owner'), 'OWNER');

      expect(formatGlaci(2500), '2.500');
      expect(formatGlaci(1000000), '1.000.000');
      expect(formatGlaci(-500), '-500');
      expect(formatDurationShort(3665), '1h 1m');
      expect(formatDurationShort(95), '1m 35s');
    });
  });

  group('extractApiError & buildLiveWsUri (api_client.dart)', () {
    test('extracts { error: { code, message, details } } from DioException', () {
      final reqOpts = RequestOptions(path: '/api/exchange/instant-buy');
      final dioErr = DioException(
        requestOptions: reqOpts,
        type: DioExceptionType.badResponse,
        response: Response<Map<String, dynamic>>(
          requestOptions: reqOpts,
          statusCode: 400,
          data: <String, dynamic>{
            'error': <String, dynamic>{
              'code': 'VALIDATION_ERROR',
              'message': 'Datele trimise nu sunt valide.',
              'details': <String, dynamic>{
                'quantity': ['Numărul trebuie să fie între 1 și 10000'],
              },
            },
          },
        ),
      );

      final apiErr = extractApiError(dioErr);
      expect(apiErr.code, 'VALIDATION_ERROR');
      expect(apiErr.message, 'Datele trimise nu sunt valide.');
      expect(apiErr.statusCode, 400);
      expect(apiErr.details?['quantity'], ['Numărul trebuie să fie între 1 și 10000']);
      expect(apiErr.toString(), 'Datele trimise nu sunt valide.');
    });

    test('handles INSUFFICIENT_FUNDS, timeout, connectionError & non-JSON errors', () {
      final reqOpts = RequestOptions(path: '/api/bank/deposit');

      final fundsErr = extractApiError(
        DioException(
          requestOptions: reqOpts,
          type: DioExceptionType.badResponse,
          response: Response<Map<String, dynamic>>(
            requestOptions: reqOpts,
            statusCode: 409,
            data: <String, dynamic>{
              'error': <String, dynamic>{
                'code': 'INSUFFICIENT_FUNDS',
                'message': 'Nu ai suficienți Glaci în portofel.',
              },
            },
          ),
        ),
      );
      expect(fundsErr.code, 'INSUFFICIENT_FUNDS');
      expect(fundsErr.statusCode, 409);

      final timeoutErr = extractApiError(
        DioException(
          requestOptions: reqOpts,
          type: DioExceptionType.connectionTimeout,
        ),
      );
      expect(timeoutErr.code, 'TIMEOUT');

      final netErr = extractApiError(
        DioException(
          requestOptions: reqOpts,
          type: DioExceptionType.connectionError,
        ),
      );
      expect(netErr.code, 'NETWORK_ERROR');

      final rawHttpErr = extractApiError(
        DioException(
          requestOptions: reqOpts,
          type: DioExceptionType.badResponse,
          message: 'Bad Gateway',
          response: Response<String>(
            requestOptions: reqOpts,
            statusCode: 502,
            data: 'Bad Gateway',
          ),
        ),
      );
      expect(rawHttpErr.code, 'HTTP_502');
      expect(rawHttpErr.statusCode, 502);

      const passthrough = ApiError(code: 'CONFLICT', message: 'Deja votat');
      expect(extractApiError(passthrough), same(passthrough));
    });

    test('buildLiveWsUri attaches token query param only when non-empty', () {
      final anon = buildLiveWsUri(null);
      expect(anon.path, '/ws/live');
      expect(anon.queryParameters, isEmpty);

      final authed = buildLiveWsUri('jwt-token-123');
      expect(authed.path, '/ws/live');
      expect(authed.queryParameters['token'], 'jwt-token-123');
    });
  });
}
