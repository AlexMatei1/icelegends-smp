import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:icelegends_app/core/api/api_client.dart';
import 'package:icelegends_app/core/auth/auth_provider.dart';
import 'package:icelegends_app/shared/models/clan.dart';

void main() {
  group('Clan.fromJson', () {
    test('parses integer member count', () {
      final clan = Clan.fromJson({
        'id': 1,
        'name': 'FrostGuard',
        'tag': 'ICE',
        'owner_name': 'Alex',
        'description': 'Clan de test',
        'members': 5,
        'wins': 3,
      });
      expect(clan.members, 5);
      expect(clan.memberList, isEmpty);
    });

    test('parses List of ClanMember without throwing TypeError', () {
      final clan = Clan.fromJson({
        'id': 2,
        'name': 'Glacier',
        'tag': 'GLC',
        'owner_name': 'Alex',
        'members': [
          {
            'uuid': '00000000-0000-0000-0000-000000000001',
            'username': 'Alex',
            'role': 'leader',
            'joined_at': 1700000000,
          },
        ],
        'wins': 1,
      });
      expect(clan.members, 1);
      expect(clan.memberList.length, 1);
      expect(clan.memberList.first.username, 'Alex');
    });
  });

  group('AuthState.isAdmin', () {
    test('returns true only for staff roles', () {
      expect(const AuthState(status: AuthStatus.authenticated, role: 'player').isAdmin, isFalse);
      expect(const AuthState(status: AuthStatus.authenticated, role: 'moderator').isAdmin, isTrue);
      expect(const AuthState(status: AuthStatus.authenticated, role: 'admin').isAdmin, isTrue);
      expect(const AuthState(status: AuthStatus.authenticated, role: 'owner').isAdmin, isTrue);
    });
  });

  group('extractApiError', () {
    test('extracts server error string from DioException', () {
      final err = DioException(
        requestOptions: RequestOptions(path: '/test'),
        response: Response(
          requestOptions: RequestOptions(path: '/test'),
          statusCode: 400,
          data: {'error': 'Fonduri insuficiente.'},
        ),
      );
      expect(extractApiError(err), 'Fonduri insuficiente.');
    });

    test('returns fallback for non-Dio errors', () {
      expect(extractApiError(Exception('boom'), 'Fallback'), 'Fallback');
    });
  });
}
