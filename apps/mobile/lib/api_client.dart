import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Same base URL convention as the Web/Admin apps' lib/api.ts.
///
/// Local Product Completion Phase (2026-08-22): the default below
/// (`http://localhost:3000/api/v1`) is correct for Web/Chrome and for the
/// iOS Simulator (which reaches the host machine's own localhost
/// directly), but NOT for Android — the emulator's `localhost` refers to
/// the emulated device itself, never the host. Pass a real value at build
/// or run time instead, via `--dart-define`:
///
///   Android emulator:        `--dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1`
///   Android physical device: `--dart-define=API_BASE_URL=http://YOUR_HOST_LAN_IP:3000/api/v1`
///   iOS Simulator / Web:     no override needed (the default already works)
///   iOS physical device:     `--dart-define=API_BASE_URL=http://YOUR_HOST_LAN_IP:3000/api/v1`
///
/// See the root README's local-run instructions for the exact commands.
/// The `10.0.2.2` emulator alias and `localhost` are both allow-listed for
/// cleartext HTTP in android/app/src/main/res/xml/network_security_config.xml
/// (Android blocks plain http:// to arbitrary hosts by default) — a LAN IP
/// for a physical device is NOT pre-allow-listed there and needs its own
/// entry added temporarily, per that file's own comment.
const String apiBase = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://localhost:3000/api/v1',
);

class ApiException implements Exception {
  final String code;
  final String message;
  ApiException(this.code, this.message);
  @override
  String toString() => message;
}

class ApiClient {
  static Future<String?> get accessToken async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString('chonai_access_token');
  }

  static Future<void> setTokens(String accessToken, String refreshToken) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('chonai_access_token', accessToken);
    await prefs.setString('chonai_refresh_token', refreshToken);
  }

  static Future<void> clearTokens() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('chonai_access_token');
    await prefs.remove('chonai_refresh_token');
  }

  static Future<dynamic> request(String method, String path, {Map<String, dynamic>? body}) async {
    final token = await accessToken;
    final uri = Uri.parse('$apiBase$path');
    final headers = {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };

    late http.Response res;
    switch (method) {
      case 'GET':
        res = await http.get(uri, headers: headers);
        break;
      case 'POST':
        res = await http.post(uri, headers: headers, body: body != null ? jsonEncode(body) : null);
        break;
      case 'PATCH':
        res = await http.patch(uri, headers: headers, body: body != null ? jsonEncode(body) : null);
        break;
      case 'DELETE':
        res = await http.delete(uri, headers: headers);
        break;
      default:
        throw ApiException('UNKNOWN_METHOD', 'Unsupported method $method');
    }

    dynamic decoded;
    try {
      decoded = jsonDecode(res.body);
    } on FormatException {
      throw ApiException('INVALID_RESPONSE', 'Invalid server response');
    }
    if (res.statusCode >= 400 || decoded['error'] != null) {
      final err = decoded['error'] ?? {'code': 'UNKNOWN', 'message': 'Request failed'};
      throw ApiException(err['code'], err['message']);
    }
    return decoded['data'];
  }

  static Future<dynamic> get(String path) => request('GET', path);
  static Future<dynamic> post(String path, [Map<String, dynamic>? body]) => request('POST', path, body: body);
  static Future<dynamic> patch(String path, [Map<String, dynamic>? body]) => request('PATCH', path, body: body);
  static Future<dynamic> delete(String path) => request('DELETE', path);
}
