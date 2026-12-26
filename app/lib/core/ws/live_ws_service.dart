import 'dart:async';
import 'dart:convert';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../api/api_client.dart';

class LiveWsFrame {
  final String type;
  final String ts;
  final Map<String, dynamic> data;

  const LiveWsFrame({
    required this.type,
    required this.ts,
    required this.data,
  });

  factory LiveWsFrame.fromJson(Map<String, dynamic> json) {
    final rawData = json['data'];
    return LiveWsFrame(
      type: json['type']?.toString() ?? '',
      ts: json['ts']?.toString() ?? '',
      data: rawData is Map<String, dynamic>
          ? rawData
          : (rawData is Map ? Map<String, dynamic>.from(rawData) : const {}),
    );
  }
}

class LiveWsService {
  LiveWsService._();
  static final LiveWsService instance = LiveWsService._();

  final StreamController<LiveWsFrame> _frameController =
      StreamController<LiveWsFrame>.broadcast();
  final StreamController<bool> _connectedController =
      StreamController<bool>.broadcast();

  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _channelSub;
  Timer? _heartbeatTimer;
  Timer? _reconnectTimer;

  bool _isConnected = false;
  bool _manualDisconnect = false;
  int _backoffSeconds = 1;

  Stream<LiveWsFrame> get frames => _frameController.stream;
  Stream<bool> get connectionState => _connectedController.stream;
  bool get isConnected => _isConnected;

  void connect() {
    _manualDisconnect = false;
    _reconnectTimer?.cancel();
    _closeActiveSocket();

    final uri = buildLiveWsUri(ApiClient.instance.accessToken);
    try {
      final channel = WebSocketChannel.connect(uri);
      _channel = channel;

      _channelSub = channel.stream.listen(
        (raw) {
          if (raw is! String) return;
          try {
            final decoded = jsonDecode(raw);
            if (decoded is Map<String, dynamic>) {
              final frame = LiveWsFrame.fromJson(decoded);
              if (frame.type == 'connected') {
                _backoffSeconds = 1;
                _setConnected(true);
              }
              if (!_frameController.isClosed) {
                _frameController.add(frame);
              }
            }
          } catch (_) {
            // Ignore malformed frame.
          }
        },
        onError: (_) {
          _handleDisconnect();
        },
        onDone: () {
          final closeCode = channel.closeCode;
          _setConnected(false);
          if (closeCode == 4401) {
            return;
          }
          _handleDisconnect();
        },
        cancelOnError: false,
      );

      _startHeartbeat();
    } catch (_) {
      _handleDisconnect();
    }
  }

  void reconnectWithCurrentToken() {
    connect();
  }

  void disconnect() {
    _manualDisconnect = true;
    _reconnectTimer?.cancel();
    _closeActiveSocket();
    _setConnected(false);
  }

  bool sendJson(Map<String, dynamic> payload) {
    final ch = _channel;
    if (ch == null) return false;
    try {
      ch.sink.add(jsonEncode(payload));
      return true;
    } catch (_) {
      return false;
    }
  }

  bool sendConsoleCommand({
    required String commandId,
    required String command,
  }) {
    return sendJson({
      'type': 'console_cmd',
      'data': {
        'commandId': commandId,
        'command': command,
      },
    });
  }

  void _startHeartbeat() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = Timer.periodic(const Duration(seconds: 25), (_) {
      sendJson({
        'type': 'ping',
        'data': {
          'clientTs': DateTime.now().toUtc().toIso8601String(),
        },
      });
    });
  }

  void _handleDisconnect() {
    _setConnected(false);
    _closeActiveSocket();
    if (_manualDisconnect) return;

    final delay = Duration(seconds: _backoffSeconds);
    _backoffSeconds = (_backoffSeconds * 2).clamp(1, 30);
    _reconnectTimer?.cancel();
    _reconnectTimer = Timer(delay, () {
      if (!_manualDisconnect) {
        connect();
      }
    });
  }

  void _closeActiveSocket() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
    _channelSub?.cancel();
    _channelSub = null;
    try {
      _channel?.sink.close();
    } catch (_) {
      // Ignore sink close errors.
    }
    _channel = null;
  }

  void _setConnected(bool value) {
    if (_isConnected == value) return;
    _isConnected = value;
    if (!_connectedController.isClosed) {
      _connectedController.add(value);
    }
  }
}
