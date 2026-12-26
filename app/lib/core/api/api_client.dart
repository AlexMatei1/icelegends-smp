import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const String kApiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://localhost:4000',
);

Uri buildLiveWsUri(String? accessToken) {
  final base = Uri.parse(kApiBaseUrl);
  final scheme = base.scheme == 'https' ? 'wss' : 'ws';
  return Uri(
    scheme: scheme,
    host: base.host,
    port: base.hasPort ? base.port : null,
    path: '/ws/live',
    queryParameters: (accessToken != null && accessToken.isNotEmpty)
        ? {'token': accessToken}
        : null,
  );
}

class ApiError implements Exception {
  final String code;
  final String message;
  final int? statusCode;
  final Map<String, List<String>>? details;

  const ApiError({
    required this.code,
    required this.message,
    this.statusCode,
    this.details,
  });

  @override
  String toString() => message;
}

ApiError extractApiError(Object error) {
  if (error is ApiError) return error;

  if (error is DioException) {
    final status = error.response?.statusCode;
    final data = error.response?.data;

    if (data is Map<String, dynamic>) {
      final errObj = data['error'];
      if (errObj is Map<String, dynamic>) {
        final code = errObj['code']?.toString() ?? 'INTERNAL_ERROR';
        final message = errObj['message']?.toString() ?? 'Eroare neașteptată.';
        Map<String, List<String>>? details;
        final rawDetails = errObj['details'];
        if (rawDetails is Map) {
          details = {};
          rawDetails.forEach((key, value) {
            if (value is List) {
              details![key.toString()] =
                  value.map((e) => e.toString()).toList();
            }
          });
        }
        return ApiError(
          code: code,
          message: message,
          statusCode: status,
          details: details,
        );
      }
    }

    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout) {
      return const ApiError(
        code: 'TIMEOUT',
        message: 'Conexiunea la server a expirat. Încearcă din nou.',
      );
    }

    if (error.type == DioExceptionType.connectionError) {
      return const ApiError(
        code: 'NETWORK_ERROR',
        message: 'Nu s-a putut contacta serverul IceLegends.',
      );
    }

    return ApiError(
      code: 'HTTP_${status ?? 0}',
      message: error.message ?? 'Eroare de comunicare cu serverul.',
      statusCode: status,
    );
  }

  return ApiError(
    code: 'UNKNOWN_ERROR',
    message: error.toString(),
  );
}

class ApiClient {
  ApiClient._() {
    _dio = Dio(
      BaseOptions(
        baseUrl: kApiBaseUrl,
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 15),
        sendTimeout: const Duration(seconds: 10),
        headers: const {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    _refreshDio = Dio(
      BaseOptions(
        baseUrl: kApiBaseUrl,
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 15),
        headers: const {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          final token = _accessToken;
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final status = err.response?.statusCode;
          final path = err.requestOptions.path;
          final isAuthEndpoint = path.startsWith('/api/auth/login') ||
              path.startsWith('/api/auth/register') ||
              path.startsWith('/api/auth/refresh');
          final alreadyRetried = err.requestOptions.extra['_retried'] == true;

          if (status == 401 && !isAuthEndpoint && !alreadyRetried) {
            final refreshed = await _attemptTokenRefresh();
            if (refreshed && _accessToken != null) {
              final opts = err.requestOptions;
              opts.extra['_retried'] = true;
              opts.headers['Authorization'] = 'Bearer $_accessToken';
              try {
                final retryResponse = await _dio.fetch(opts);
                return handler.resolve(retryResponse);
              } on DioException catch (retryErr) {
                return handler.next(retryErr);
              }
            } else {
              await clearTokens();
              onUnauthorized?.call();
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  static final ApiClient instance = ApiClient._();

  static const String _kAccessKey = 'icelegends_v4_access_token';
  static const String _kRefreshKey = 'icelegends_v4_refresh_token';

  final FlutterSecureStorage _storage = const FlutterSecureStorage(
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock_this_device,
    ),
  );

  late final Dio _dio;
  late final Dio _refreshDio;

  String? _accessToken;
  String? _refreshToken;
  Completer<bool>? _refreshCompleter;

  VoidCallback? onUnauthorized;

  Dio get dio => _dio;
  String? get accessToken => _accessToken;
  String? get refreshToken => _refreshToken;

  Future<void> hydrateTokens() async {
    try {
      _accessToken = await _storage.read(key: _kAccessKey);
      _refreshToken = await _storage.read(key: _kRefreshKey);
    } catch (_) {
      _accessToken = null;
      _refreshToken = null;
    }
  }

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    _accessToken = accessToken;
    _refreshToken = refreshToken;
    try {
      await _storage.write(key: _kAccessKey, value: accessToken);
      await _storage.write(key: _kRefreshKey, value: refreshToken);
    } catch (_) {
      // In-memory cache still holds valid tokens for current session.
    }
  }

  Future<void> clearTokens() async {
    _accessToken = null;
    _refreshToken = null;
    try {
      await _storage.delete(key: _kAccessKey);
      await _storage.delete(key: _kRefreshKey);
    } catch (_) {
      // Ignore keychain cleanup errors.
    }
  }

  Future<bool> _attemptTokenRefresh() async {
    final currentRefresh = _refreshToken;
    if (currentRefresh == null || currentRefresh.isEmpty) {
      return false;
    }

    if (_refreshCompleter != null) {
      return _refreshCompleter!.future;
    }

    _refreshCompleter = Completer<bool>();
    try {
      final res = await _refreshDio.post<Map<String, dynamic>>(
        '/api/auth/refresh',
        data: {'refreshToken': currentRefresh},
      );
      final data = res.data;
      final newAccess = data?['accessToken']?.toString();
      final newRefresh = data?['refreshToken']?.toString();
      if (newAccess != null &&
          newAccess.isNotEmpty &&
          newRefresh != null &&
          newRefresh.isNotEmpty) {
        await saveTokens(accessToken: newAccess, refreshToken: newRefresh);
        _refreshCompleter!.complete(true);
        return true;
      }
      _refreshCompleter!.complete(false);
      return false;
    } catch (_) {
      _refreshCompleter!.complete(false);
      return false;
    } finally {
      _refreshCompleter = null;
    }
  }
}
