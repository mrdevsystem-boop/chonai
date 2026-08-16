import 'api_client.dart';
import 'models.dart';

/// Slice 01 simplification, mirrors apps/web/lib/useCurrentFamily.ts: uses
/// the user's first family (multi-family switching is out of scope).
Future<Family?> fetchCurrentFamily() async {
  final data = await ApiClient.get('/families') as List<dynamic>;
  if (data.isEmpty) return null;
  return Family.fromJson(data.first as Map<String, dynamic>);
}
