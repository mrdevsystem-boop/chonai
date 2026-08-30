import 'api_client.dart';
import 'models.dart';

/// Slice 01 simplification, mirrors apps/web/lib/useCurrentFamily.ts: uses
/// the user's first family (multi-family switching is out of scope).
///
/// Phase 7B (Mobile public-first audit, Owner decision 2026-08-30): mirrors
/// Web's own `useCurrentFamily({ allowGuest })` fix exactly. Default
/// `allowGuest: false` (unchanged): calls `/families` unconditionally, so a
/// guest's 401 still surfaces as an `ApiException` for the caller to gate
/// on — every existing caller (`ai`, `family_hub`, `deal_radar` doesn't use
/// this one but follows the same shape, `toi` uses `/auth/me` directly)
/// keeps its current protected behavior. `allowGuest: true` is passed only
/// by `TrangChuScreen` — the one screen meant to render without a session —
/// and returns `null` immediately, without ever calling the network, when
/// there's no token.
Future<Family?> fetchCurrentFamily({bool allowGuest = false}) async {
  if (allowGuest && await ApiClient.accessToken == null) {
    return null;
  }
  final data = await ApiClient.get('/families') as List<dynamic>;
  if (data.isEmpty) return null;
  return Family.fromJson(data.first as Map<String, dynamic>);
}
