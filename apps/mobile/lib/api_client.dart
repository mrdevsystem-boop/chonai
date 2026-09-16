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

  static Future<String?> get _refreshToken async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString('chonai_refresh_token');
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

  /// Coalesces concurrent refresh attempts into a single in-flight call.
  ///
  /// Root cause (found live, 2026-09-16, "Gia đình tab logs the user out"
  /// investigation): the access token issued at login is short-lived
  /// (`JWT_ACCESS_TOKEN_TTL_SECONDS=900` = 15 minutes) and this client
  /// stored the accompanying refresh token but never once used it — every
  /// screen's own `ApiException` handling (`_needsAuth`/`AuthRequiredPrompt`
  /// on the screens that bother to check, a bare dead-end error on the ones
  /// that don't, e.g. `TrangChuScreen`/`NotificationsScreenBody`) only ever
  /// sees "you're unauthenticated," indistinguishable from a real logout,
  /// the moment any 15-minute-old session touches a protected endpoint
  /// again. A normal multi-screen regression pass routinely exceeds that
  /// window. `/auth/refresh` already existed and already worked
  /// (`apps/api/src/auth/auth.controller.ts`) — it was simply never called.
  ///
  /// Several screens fire multiple protected calls together via
  /// `Future.wait` (e.g. `FamilyHubScreen`, `TrangChuScreen`), so once the
  /// access token has expired they can all 401 at the same instant. The
  /// backend rotates refresh tokens (single-use — see `AuthService.refresh`
  /// deleting the old key before issuing a new pair), so firing one refresh
  /// call per failing request would let only the first succeed and fail the
  /// rest with "Invalid or expired refresh token." Caching the in-flight
  /// `Future` here means every concurrent 401 waits on and shares the same
  /// single refresh instead.
  static Future<bool>? _refreshFuture;

  static Future<bool> _refreshAccessToken() {
    return _refreshFuture ??= _doRefresh().whenComplete(() => _refreshFuture = null);
  }

  static Future<bool> _doRefresh() async {
    final rt = await _refreshToken;
    if (rt == null) return false;
    try {
      final uri = Uri.parse('$apiBase/auth/refresh');
      final res = await http.post(
        uri,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'refreshToken': rt}),
      );
      if (res.statusCode >= 400) {
        // The refresh token itself is dead (expired, already used, or the
        // account was logged out elsewhere) — the stored session cannot be
        // revived. Clear it so the next protected call fails fast as a
        // plain "no token" guest request instead of retrying a refresh that
        // can only fail the same way again.
        await clearTokens();
        return false;
      }
      final decoded = jsonDecode(res.body) as Map<String, dynamic>;
      final data = decoded['data'] as Map<String, dynamic>?;
      final newAccess = data?['accessToken'] as String?;
      final newRefresh = data?['refreshToken'] as String?;
      if (newAccess == null || newRefresh == null) return false;
      await setTokens(newAccess, newRefresh);
      return true;
    } catch (_) {
      // Network/parse failure — leave whatever tokens are stored alone
      // rather than risk discarding a still-good session over a transient
      // connectivity blip.
      return false;
    }
  }

  static Future<dynamic> request(String method, String path, {Map<String, dynamic>? body, bool retrying = false}) async {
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
      // Only a genuinely-expired/invalid *access* token is worth retrying —
      // `token != null` excludes calls that were already unauthenticated on
      // purpose (a guest screen with no token never had a session to
      // refresh), and `!retrying` guarantees at most one refresh-and-retry
      // per call so a still-401-after-refresh response falls through to the
      // normal error below instead of looping.
      if (!retrying && token != null && res.statusCode == 401 && err['code'] == 'UNAUTHORIZED') {
        final refreshed = await _refreshAccessToken();
        if (refreshed) {
          return request(method, path, body: body, retrying: true);
        }
      }
      throw ApiException(err['code'], err['message']);
    }
    return decoded['data'];
  }

  static Future<dynamic> get(String path) => request('GET', path);
  static Future<dynamic> post(String path, [Map<String, dynamic>? body]) => request('POST', path, body: body);
  static Future<dynamic> patch(String path, [Map<String, dynamic>? body]) => request('PATCH', path, body: body);
  static Future<dynamic> delete(String path) => request('DELETE', path);
}
