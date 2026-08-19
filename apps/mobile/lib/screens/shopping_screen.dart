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
        return RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            children: [
              for (final item in _items!)
                ListTile(
                  title: Text(item.name),
                  subtitle: item.quantity != null ? Text(item.quantity!) : null,
                  trailing: item.status == 'PURCHASED' || item.status == 'CANCELLED'
                      ? Text(item.status, style: const TextStyle(color: ChonaiColors.textTertiary))
                      : TextButton(onPressed: () => _completeItem(item.id), child: const Text('Đã mua')),
                ),
            ],
          ),
        );
      }),
    );
  }
}
