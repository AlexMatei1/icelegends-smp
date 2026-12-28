import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:icelegends_app/core/api.dart';

void main() {
  group('UserModel.fromJson', () {
    test('parses complete v5 user payload accurately', () {
      final json = <String, dynamic>{
        'id': 42,
        'username': 'Admin',
        'role': 'owner',
        'coins': 25000,
        'level': 14,
        'xp': 420,
        'playtimeHours': 86,
        'dailyClaimed': false,
        'online': true,
        'clanName': 'FrostGuard',
        'vaultCount': 3,
        'rpgClass': 'warden',
        'skillPoints': 5,
      };

      final user = UserModel.fromJson(json);

      expect(user.id, 42);
      expect(user.username, 'Admin');
      expect(user.role, 'owner');
      expect(user.coins, 25000);
      expect(user.level, 14);
      expect(user.xp, 420);
      expect(user.playtimeHours, 86);
      expect(user.dailyClaimed, isFalse);
      expect(user.online, isTrue);
      expect(user.clanName, 'FrostGuard');
      expect(user.vaultCount, 3);
      expect(user.rpgClass, 'warden');
      expect(user.skillPoints, 5);
      expect(user.isStaff, isTrue);
      expect(user.canRunConsole, isTrue);
      expect(user.xpProgress, closeTo(0.42, 0.0001));
    });

    test('handles optional fields, nulls, and stringified numbers safely', () {
      final user = UserModel.fromJson(<String, dynamic>{
        'id': '7',
        'username': '  Steve  ',
        'role': 'PLAYER',
        'coins': '1500',
        'level': '2',
        'xp': 1000,
        'playtimeHours': '12.5',
        'dailyClaimed': 1,
        'online': 0,
        'clanName': null,
        'vaultCount': null,
        'rpgClass': '   ',
      });

      expect(user.id, 7);
      expect(user.username, 'Steve');
      expect(user.role, 'player');
      expect(user.coins, 1500);
      expect(user.level, 2);
      expect(user.playtimeHours, 12.5);
      expect(user.dailyClaimed, isTrue);
      expect(user.online, isFalse);
      expect(user.clanName, isNull);
      expect(user.vaultCount, 0);
      expect(user.rpgClass, isNull);
      expect(user.skillPoints, 0);
      expect(user.isStaff, isFalse);
      expect(user.canRunConsole, isFalse);
      expect(user.xpProgress, 1.0);
    });

    test('distinguishes mod, admin, and owner permissions', () {
      final mod = UserModel.fromJson(const {'id': 1, 'username': 'M', 'role': 'mod'});
      final admin = UserModel.fromJson(const {'id': 2, 'username': 'A', 'role': 'admin'});

      expect(mod.isStaff, isTrue);
      expect(mod.canRunConsole, isFalse);
      expect(admin.isStaff, isTrue);
      expect(admin.canRunConsole, isTrue);
    });

    test('round-trips through toJson preserving all v5 keys', () {
      const original = UserModel(
        id: 9,
        username: 'KairoMC',
        role: 'player',
        coins: 3400,
        level: 5,
        xp: 250,
        playtimeHours: 18,
        dailyClaimed: true,
        online: true,
        clanName: 'GlacierBorn',
        vaultCount: 2,
        rpgClass: 'mage',
        skillPoints: 3,
      );

      final decoded = UserModel.fromJson(original.toJson());
      expect(decoded.toJson(), equals(original.toJson()));
    });
  });

  group('extractError', () {
    final requestOptions = RequestOptions(path: '/api/auth/login');

    test('extracts { error: string } from DioException map body', () {
      final error = DioException(
        requestOptions: requestOptions,
        response: Response<dynamic>(
          requestOptions: requestOptions,
          statusCode: 401,
          data: const {'error': 'Nume de utilizator sau parolă incorectă.'},
        ),
        type: DioExceptionType.badResponse,
      );

      expect(extractError(error), 'Nume de utilizator sau parolă incorectă.');
    });

    test('extracts { error: string } from JSON string response body', () {
      final error = DioException(
        requestOptions: requestOptions,
        response: Response<dynamic>(
          requestOptions: requestOptions,
          statusCode: 400,
          data: jsonEncode(const {'error': 'Fonduri insuficiente.'}),
        ),
        type: DioExceptionType.badResponse,
      );

      expect(extractError(error), 'Fonduri insuficiente.');
    });

    test('returns friendly messages for timeout and connection errors', () {
      final timeout = DioException(
        requestOptions: requestOptions,
        type: DioExceptionType.connectionTimeout,
      );
      final offline = DioException(
        requestOptions: requestOptions,
        type: DioExceptionType.connectionError,
      );

      expect(extractError(timeout), contains('expirat'));
      expect(extractError(offline), contains('contacta serverul'));
    });

    test('returns HTTP status error when response has no error string', () {
      final error = DioException(
        requestOptions: requestOptions,
        response: Response<dynamic>(
          requestOptions: requestOptions,
          statusCode: 502,
          data: const {'message': 'ignored'},
        ),
        type: DioExceptionType.badResponse,
      );

      expect(extractError(error), 'Eroare server (502).');
    });

    test('returns ApiException message and custom fallback for unknown errors', () {
      expect(extractError(const ApiException('Eroare custom')), 'Eroare custom');
      expect(
        extractError(StateError('boom'), fallback: 'Fallback error'),
        'Fallback error',
      );
    });
  });
}
