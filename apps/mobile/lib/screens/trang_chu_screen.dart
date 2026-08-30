import 'package:flutter/material.dart';
import '../api_client.dart';
import '../auth_prompt.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import 'family_hub_screen.dart';
import 'deal_radar_screen.dart';
import 'business_screen.dart';

/// Screen: trangChu (Mobile.dc.html purpose_vi: "Trang chủ tổng hợp CHỌNAI —
/// điểm vào AI, Deal, Gia đình, Doanh nghiệp và gợi ý cá nhân hoá"). This is
/// a SEPARATE screen from `home` (Slice 05 Decision A, Option 2 — literal
/// canonical IA, do not merge). Approved reads only: GET /ai/suggestions,
/// GET /tasks?due=today, GET /calendar/events?range=today.
///
/// Local Product Completion Phase (2026-08-22): the Deal/Doanh nghiệp
/// sections used to be honest coming-soon placeholders here, but both
/// pillars gained real, functional screens in Slice 06/07 — this file's
/// own placeholders had simply gone stale and were never repointed
/// (LOCAL_PRODUCT_COMPLETION_READINESS_REPORT.md §4). Both now navigate to
/// their real screens.
///
/// Deviation note: the raw Mobile.dc.html mockup references a
/// `GET /home/summary` aggregate endpoint that does not exist in
/// CHONAI_DESIGN_TO_CODE_PACKAGE.md's reconciled manifest and has no
/// matching OPEN_ISSUES.md entry (checked "C19") — treated as stale, not
/// built; this screen composes the same content from already-approved reads
/// instead, per Slice 05's explicit backend-scope constraint.
class TrangChuScreen extends StatefulWidget {
  const TrangChuScreen({super.key});
  @override
  State<TrangChuScreen> createState() => _TrangChuScreenState();
}

class _TrangChuScreenState extends State<TrangChuScreen> {
  Family? _family;
  List<AiSuggestion> _suggestions = [];
  Task? _nextTask;
  CalendarEvent? _nextEvent;
  bool _loading = true;
  bool _isGuest = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// Phase 7B (Mobile public-first audit, Owner decision 2026-08-30):
  /// mirrors apps/web/app/home/page.tsx's `useCurrentFamily({allowGuest:
  /// true})` — a guest (no token) is the expected default now that this is
  /// the app's public entry point, not an error. `_isGuest` distinguishes
  /// that from "logged in, zero families" (`_family == null && !_isGuest`)
  /// so `build()` doesn't reuse the wrong copy for the wrong state.
  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    _isGuest = await ApiClient.accessToken == null;
    try {
      final family = await fetchCurrentFamily(allowGuest: true);
      if (family == null) {
        setState(() {
          _family = null;
          _loading = false;
        });
        return;
      }
      final results = await Future.wait([
        ApiClient.get('/ai/suggestions?familyId=${family.id}'),
        ApiClient.get('/tasks?familyId=${family.id}&due=today'),
        ApiClient.get('/calendar/events?familyId=${family.id}&range=today'),
      ]);
      final tasks = (results[1] as List).map((e) => Task.fromJson(e)).toList();
      final events = (results[2] as List).map((e) => CalendarEvent.fromJson(e)).toList();
      setState(() {
        _family = family;
        _suggestions = (results[0] as List).map((e) => AiSuggestion.fromJson(e)).toList();
        _nextTask = tasks.isNotEmpty ? tasks.first : null;
        _nextEvent = events.isNotEmpty ? events.first : null;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _openFamilyHub() {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => const _FamilyHubPushScreen()));
  }

  void _push(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        children: [
          Text('CHỌNAI', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: ChonaiSpacing.s16),
          // Decorative search entry point — no search feature is in Slice 05
          // scope, so this is intentionally non-interactive (documented
          // deviation, same treatment as the disabled push-notification
          // toggle on Settings).
          Container(
            padding: const EdgeInsets.symmetric(horizontal: ChonaiSpacing.s16, vertical: ChonaiSpacing.s12),
            decoration: BoxDecoration(
              color: ChonaiColors.backgroundPrimary,
              borderRadius: BorderRadius.circular(ChonaiRadius.md),
              border: Border.all(color: ChonaiColors.borderDefault),
            ),
            child: Row(
              children: [
                const Icon(Icons.search, color: ChonaiColors.textTertiary),
                const SizedBox(width: ChonaiSpacing.s8),
                Text('Tìm kiếm...', style: const TextStyle(color: ChonaiColors.textTertiary)),
              ],
            ),
          ),
          const SizedBox(height: ChonaiSpacing.s24),
          if (_suggestions.isNotEmpty) ...[
            Wrap(
              spacing: ChonaiSpacing.s8,
              runSpacing: ChonaiSpacing.s8,
              children: _suggestions.map((s) => Chip(label: Text(s.text))).toList(),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
          ],
          const Text('DEAL DÀNH CHO BẠN', style: TextStyle(fontWeight: FontWeight.bold, color: ChonaiColors.textTertiary, fontSize: 12)),
          const SizedBox(height: ChonaiSpacing.s8),
          Card(
            margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
            child: ListTile(
              leading: const Icon(Icons.local_offer_outlined, color: ChonaiColors.actionPrimary),
              title: const Text('Deal Radar'),
              subtitle: const Text('Theo dõi giá, cảnh báo khi có deal tốt'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _push(const DealRadarScreen()),
            ),
          ),
          const SizedBox(height: ChonaiSpacing.s16),
          const Text('GIA ĐÌNH', style: TextStyle(fontWeight: FontWeight.bold, color: ChonaiColors.textTertiary, fontSize: 12)),
          const SizedBox(height: ChonaiSpacing.s8),
          // Phase 7B: "guest" and "logged in, zero families" are different
          // states and shouldn't share copy — mirrors the same distinction
          // made on Web's Home (apps/web/app/home/page.tsx).
          if (_isGuest)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(ChonaiSpacing.s16),
                child: AuthRequiredPrompt(
                  message: 'Đăng nhập để xem việc, sự kiện và gợi ý dành riêng cho gia đình bạn.',
                  onAuthenticated: _load,
                ),
              ),
            )
          else if (_family == null)
            const Card(child: Padding(padding: EdgeInsets.all(ChonaiSpacing.s16), child: Text('Bạn chưa thuộc gia đình nào.')))
          else
            Card(
              child: ListTile(
                leading: const Icon(Icons.family_restroom_outlined, color: ChonaiColors.actionPrimary),
                title: Text(_nextTask?.title ?? _nextEvent?.title ?? 'Không có việc cần làm hôm nay'),
                subtitle: _nextEvent != null ? Text(_nextEvent!.startAt) : null,
                trailing: const Icon(Icons.chevron_right),
                onTap: _openFamilyHub,
              ),
            ),
          const SizedBox(height: ChonaiSpacing.s16),
          const Text('DOANH NGHIỆP', style: TextStyle(fontWeight: FontWeight.bold, color: ChonaiColors.textTertiary, fontSize: 12)),
          const SizedBox(height: ChonaiSpacing.s8),
          Card(
            child: ListTile(
              leading: const Icon(Icons.storefront_outlined, color: ChonaiColors.actionPrimary),
              title: const Text('Doanh nghiệp'),
              subtitle: const Text('Giải pháp phần mềm cho doanh nghiệp của bạn'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _push(const BusinessScreen()),
            ),
          ),
        ],
      ),
    );
  }
}

class _FamilyHubPushScreen extends StatelessWidget {
  const _FamilyHubPushScreen();
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Gia đình')), body: const FamilyHubScreen());
}
