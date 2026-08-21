import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: aiMemory (Mobile.dc.html `is.aiMemory`) — GET /ai-memory,
/// DELETE /ai-memory/:id, DELETE /ai-memory. Category counts are real,
/// computed from the live GET /ai-memory response (the mockup's illustrative
/// numbers — habits=12, products=28, etc. — are design placeholders, not a
/// contract; showing real counts for the real 4-category enum
/// (shopping/family/business/preferences) is the honest equivalent).
///
/// The mockup's two privacy toggles ("Cá nhân hoá"/"Lịch sử mua hàng") have
/// no corresponding backend field anywhere in the approved Slice 08 scope —
/// rendered disabled, same documented deviation as Settings' existing
/// "Thông báo đẩy" toggle. No export affordance is built here (Owner
/// Decision 4 — Mobile must not introduce a new file/download architecture
/// for this slice; the raw mockup itself has no export control either).
/// Delete-all is gated behind a confirmation dialog — not shown in the
/// rough mockup, but a bare unconfirmed destructive action would be a
/// usability defect, not a design fabrication.
class AiMemoryScreen extends StatefulWidget {
  const AiMemoryScreen({super.key});
  @override
  State<AiMemoryScreen> createState() => _AiMemoryScreenState();
}

class _AiMemoryScreenState extends State<AiMemoryScreen> {
  List<Map<String, dynamic>>? _items;
  String? _error;
  bool _showPrivacy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await ApiClient.get('/ai-memory') as Map<String, dynamic>;
      setState(() {
        _items = (res['items'] as List).cast<Map<String, dynamic>>();
        _error = null;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _deleteOne(String id) async {
    try {
      await ApiClient.delete('/ai-memory/$id');
      setState(() => _items!.removeWhere((e) => e['id'] == id));
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _deleteAll() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Xoá tất cả dữ liệu'),
        content: const Text('Toàn bộ những gì CHỌNAI đã ghi nhớ về bạn sẽ bị xoá vĩnh viễn. Bạn có chắc chắn?'),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Huỷ')),
          TextButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Xoá tất cả', style: TextStyle(color: ChonaiColors.statusError))),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await ApiClient.delete('/ai-memory');
      setState(() => _items = []);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Map<String, int> _categoryCounts() {
    final counts = <String, int>{};
    for (final item in _items ?? const []) {
      final category = item['category'] as String? ?? 'other';
      counts[category] = (counts[category] ?? 0) + 1;
    }
    return counts;
  }

  static const _categoryLabels = {
    'shopping': 'Mua sắm',
    'family': 'Gia đình',
    'business': 'Doanh nghiệp',
    'preferences': 'Sở thích',
  };

  @override
  Widget build(BuildContext context) {
    final counts = _categoryCounts();

    return Scaffold(
      appBar: AppBar(title: const Text('AI Memory')),
      body: _items == null
          ? Center(child: _error != null ? Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)) : const CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(ChonaiSpacing.s16),
              children: [
                Container(
                  padding: const EdgeInsets.all(ChonaiSpacing.s12),
                  decoration: BoxDecoration(color: ChonaiColors.actionSecondary, borderRadius: BorderRadius.circular(ChonaiRadius.lg)),
                  child: const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('CHỌNAI hiểu bạn như thế nào', style: TextStyle(color: ChonaiColors.actionPrimary, fontWeight: FontWeight.w600, fontSize: 14)),
                      SizedBox(height: ChonaiSpacing.s4),
                      Text('Những gì CHỌNAI ghi nhớ để cá nhân hoá trải nghiệm của bạn.', style: TextStyle(color: ChonaiColors.textSecondary, fontSize: 13)),
                    ],
                  ),
                ),
                const SizedBox(height: ChonaiSpacing.s16),
                for (final entry in _categoryLabels.entries)
                  Container(
                    height: 48,
                    decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: ChonaiColors.backgroundSecondary))),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(entry.value),
                        Text('${counts[entry.key] ?? 0} mục', style: const TextStyle(color: ChonaiColors.textTertiary, fontSize: 13)),
                      ],
                    ),
                  ),
                const SizedBox(height: ChonaiSpacing.s16),
                if (_error != null) Padding(padding: const EdgeInsets.only(bottom: ChonaiSpacing.s12), child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError))),
                if (_items!.isEmpty)
                  const Padding(padding: EdgeInsets.symmetric(vertical: ChonaiSpacing.s16), child: Text('Chưa có dữ liệu nào được ghi nhớ.', style: TextStyle(color: ChonaiColors.textTertiary)))
                else
                  for (final item in _items!)
                    Card(
                      margin: const EdgeInsets.only(bottom: ChonaiSpacing.s8),
                      child: ListTile(
                        title: Text(item['summary'] as String? ?? ''),
                        subtitle: Text(_categoryLabels[item['category']] ?? item['category'] as String? ?? ''),
                        trailing: IconButton(icon: const Icon(Icons.delete_outline, color: ChonaiColors.statusError), onPressed: () => _deleteOne(item['id'] as String)),
                      ),
                    ),
                const SizedBox(height: ChonaiSpacing.s16),
                TextButton(
                  onPressed: () => setState(() => _showPrivacy = !_showPrivacy),
                  child: Text(_showPrivacy ? 'Ẩn quyền dữ liệu' : 'Quyền dữ liệu của bạn'),
                ),
                if (_showPrivacy) ...[
                  const SizedBox(height: ChonaiSpacing.s8),
                  _DisabledToggleRow(label: 'Cá nhân hoá'),
                  _DisabledToggleRow(label: 'Lịch sử mua hàng'),
                  const SizedBox(height: ChonaiSpacing.s12),
                  OutlinedButton(
                    onPressed: _items!.isEmpty ? null : _deleteAll,
                    style: OutlinedButton.styleFrom(foregroundColor: ChonaiColors.statusError, side: const BorderSide(color: ChonaiColors.statusError)),
                    child: const Text('Xoá tất cả dữ liệu'),
                  ),
                ],
              ],
            ),
    );
  }
}

/// No backend field exists for either toggle in the approved Slice 08
/// scope — same documented pattern as Settings' "Thông báo đẩy" toggle.
class _DisabledToggleRow extends StatelessWidget {
  final String label;
  const _DisabledToggleRow({required this.label});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 44,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(fontSize: 13)),
          Switch(value: true, onChanged: null),
        ],
      ),
    );
  }
}
