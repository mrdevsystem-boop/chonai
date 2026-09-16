import 'package:flutter/material.dart';
import '../api_client.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import 'add_shopping_item_screen.dart';

/// Screen: shopping (route /shopping) — GET /shopping/lists/:id. Family
/// Shopping List, not the CHỌNAI Shopping pillar.
class ShoppingScreen extends StatefulWidget {
  const ShoppingScreen({super.key});
  @override
  State<ShoppingScreen> createState() => _ShoppingScreenState();
}

class _ShoppingScreenState extends State<ShoppingScreen> {
  String? _familyId;
  String? _listId;
  List<ShoppingItem>? _items;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final family = await fetchCurrentFamily();
      if (family == null) return;
      _familyId = family.id;
      final lists = await ApiClient.get('/shopping/lists?familyId=${family.id}');
      if ((lists as List).isEmpty) {
        setState(() {
          _listId = null;
          _items = [];
        });
        return;
      }
      _listId = lists.first['id'];
      final detail = await ApiClient.get('/shopping/lists/$_listId');
      setState(() => _items = (detail['items'] as List).map((e) => ShoppingItem.fromJson(e)).toList());
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _createList() async {
    if (_familyId == null) return;
    await ApiClient.post('/shopping/lists', {'familyId': _familyId, 'name': 'Danh sách mua sắm'});
    _load();
  }

  Future<void> _completeItem(String itemId) async {
    await ApiClient.post('/shopping/items/$itemId/complete');
    _load();
  }

  Future<void> _openAdd() async {
    if (_listId == null) return;
    final added = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, builder: (_) => AddShoppingItemSheet(listId: _listId!));
    if (added == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mua sắm')),
      floatingActionButton: _listId == null ? null : FloatingActionButton(onPressed: _openAdd, child: const Icon(Icons.add)),
      body: Builder(builder: (context) {
        if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
        if (_items == null) return const Center(child: CircularProgressIndicator());
        if (_listId == null) {
          return Center(
            child: ElevatedButton(onPressed: _createList, child: const Text('Tạo danh sách mua sắm')),
          );
        }
        if (_items!.isEmpty) return const Center(child: Text('Danh sách trống.'));
        // Grouped into Cần mua / Đã mua / Đã hủy sections — mirrors
        // apps/web/app/shopping/page.tsx's needed/purchased bucketing (and
        // Mobile.dc.html's own "CẦN MUA"/"ĐÃ MUA" section headers, t.auto18/
        // t.auto20) rather than the prior single flat list. G13 item B3:
        // CANCELLED items previously showed the raw enum string here and
        // were interleaved with everything else instead of grouped —
        // giving Cancelled its own section (like Purchased already implies
        // in the canonical design) required grouping Purchased into a
        // section too, since it had none to mirror before this fix. No
        // cancel action is added — display/grouping only.
        final needed = _items!.where((i) => i.status != 'PURCHASED' && i.status != 'CANCELLED').toList();
        final purchased = _items!.where((i) => i.status == 'PURCHASED').toList();
        final cancelled = _items!.where((i) => i.status == 'CANCELLED').toList();
        return RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            children: [
              if (needed.isNotEmpty) _shoppingSectionHeader('CẦN MUA'),
              for (final item in needed)
                ListTile(
                  title: Text(item.name),
                  subtitle: item.quantity != null ? Text(item.quantity!) : null,
                  trailing: TextButton(onPressed: () => _completeItem(item.id), child: const Text('Đã mua')),
                ),
              if (purchased.isNotEmpty) _shoppingSectionHeader('ĐÃ MUA'),
              for (final item in purchased)
                ListTile(
                  title: Text(item.name),
                  subtitle: item.quantity != null ? Text(item.quantity!) : null,
                  // Was `Text('PURCHASED', ...)` — showed the raw enum
                  // string. Now uses the same Vietnamese label Web's
                  // statusLabel map uses for the PURCHASED state
                  // (ShoppingItem.tsx: PURCHASED: "Đã mua"), matching the
                  // fix already applied to the CANCELLED section above.
                  trailing: const Text('Đã mua', style: TextStyle(color: ChonaiColors.textTertiary)),
                ),
              if (cancelled.isNotEmpty) _shoppingSectionHeader('ĐÃ HỦY'),
              for (final item in cancelled)
                ListTile(
                  title: Text(item.name),
                  subtitle: item.quantity != null ? Text(item.quantity!) : null,
                  // G13 B3: was `Text(item.status, ...)` — showed the raw
                  // "CANCELLED" enum string. Now uses the same Vietnamese
                  // label Web's statusLabel map uses (ShoppingItem.tsx),
                  // reused verbatim for cross-platform consistency.
                  trailing: const Text('Đã hủy', style: TextStyle(color: ChonaiColors.textTertiary)),
                ),
            ],
          ),
        );
      }),
    );
  }
}

/// Section header style matches Mobile.dc.html's shopping-screen "CẦN MUA"/
/// "ĐÃ MUA" headers (`font:600 12px ...;color:#8A8F98;text-transform:
/// uppercase`) — reusing that same treatment for the new "ĐÃ HỦY" section
/// rather than inventing a new visual style.
Widget _shoppingSectionHeader(String label) => Padding(
      padding: const EdgeInsets.fromLTRB(ChonaiSpacing.s16, ChonaiSpacing.s12, ChonaiSpacing.s16, ChonaiSpacing.s4),
      child: Text(
        label,
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: ChonaiColors.textTertiary),
      ),
    );
