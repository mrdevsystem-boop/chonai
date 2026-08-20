import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Same base URL convention as the Web/Admin apps' lib/api.ts. For a real
/// Android device/emulator this must point at the host machine's LAN IP,
/// not localhost — not resolved here since no device/emulator was available
/// to test against on this machine (Android SDK was not installed, see the
/// Slice 01 report's disk-space note).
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
