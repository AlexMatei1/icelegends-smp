import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const kBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'https://mc.ice4legends.com',
);

String get kWsBaseUrl => kBaseUrl.startsWith('https://')
    ? kBaseUrl.replaceFirst('https://', 'wss://')
    : kBaseUrl.replaceFirst('http://', 'ws://');

const _storage = FlutterSecureStorage(
  iOptions: IOSOptions(
    accessibility: KeychainAccessibility.first_unlock_this_device,
  ),
);

/// Extracts a clean user-facing error message from Dio or generic exceptions.
String extractApiError(Object error, [String fallback = 'A apărut o eroare.']) {
  if (error is DioException) {
    final data = error.response?.data;
    if (data is Map && data['error'] is String) {
      return data['error'] as String;
    }
    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout) {
      return 'Serverul nu a răspuns la timp.';
    }
    if (error.type == DioExceptionType.connectionError) {
      return 'Lipsă conexiune la internet.';
    }
  }
  return fallback;
}

class ApiClient {
  static final ApiClient _instance = ApiClient._internal();
  factory ApiClient() => _instance;

  late final Dio dio;
  String? _cachedToken;
  void Function()? onUnauthorized;

  ApiClient._internal() {
    dio = Dio(BaseOptions(
      baseUrl: kBaseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 15),
      headers: {'Content-Type': 'application/json'},
    ));

    dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await getToken();
        if (token != null) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        return handler.next(options);
      },
      onError: (error, handler) async {
        if (error.response?.statusCode == 401) {
          await clearToken();
          onUnauthorized?.call();
        }
        return handler.next(error);
      },
    ));
  }

  Future<void> saveToken(String token) async {
    _cachedToken = token;
    await _storage.write(key: 'player_token', value: token);
  }

  Future<void> clearToken() async {
    _cachedToken = null;
    await _storage.delete(key: 'player_token');
  }

  Future<String?> getToken() async {
    _cachedToken ??= await _storage.read(key: 'player_token');
    return _cachedToken;
  }
}

final api = ApiClient();
