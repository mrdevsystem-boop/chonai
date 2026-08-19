import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';

/// Screen: checklistDetail (route /checklists/:id) — GET /checklists/:id, POST items, complete.
class ChecklistDetailScreen extends StatefulWidget {
  final String checklistId;
  const ChecklistDetailScreen({super.key, required this.checklistId});
  @override
  State<ChecklistDetailScreen> createState() => _ChecklistDetailScreenState();
}

class _ChecklistDetailScreenState extends State<ChecklistDetailScreen> {
  String? _title;
  List<ChecklistItem>? _items;
  String? _error;
  final _newItemController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final data = await ApiClient.get('/checklists/${widget.checklistId}');
      setState(() {
        _title = data['title'];
        _items = (data['items'] as List).map((e) => ChecklistItem.fromJson(e)).toList();
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _addItem() async {
    if (_newItemController.text.trim().isEmpty) return;
    await ApiClient.post('/checklists/${widget.checklistId}/items', {'label': _newItemController.text});
    _newItemController.clear();
    _load();
  }

  Future<void> _completeItem(String itemId) async {
    await ApiClient.post('/checklists/${widget.checklistId}/items/$itemId/complete');
    _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_title ?? 'Checklist')),
      body: Builder(builder: (context) {
        if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
        if (_items == null) return const Center(child: CircularProgressIndicator());
        return Column(
          children: [
            Expanded(
              child: ListView(
                children: [
                  for (final item in _items!)
                    CheckboxListTile(
                      value: item.completedAt != null,
                      title: Text(
                        item.label,
                        style: item.completedAt != null ? const TextStyle(decoration: TextDecoration.lineThrough, color: ChonaiColors.textTertiary) : null,
                      ),
                      onChanged: item.completedAt != null ? null : (_) => _completeItem(item.id),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(ChonaiSpacing.s16),
              child: Row(
                children: [
                  Expanded(child: TextField(controller: _newItemController, decoration: const InputDecoration(hintText: 'Thêm mục mới'))),
                  IconButton(onPressed: _addItem, icon: const Icon(Icons.add_circle, color: ChonaiColors.actionPrimary)),
                ],
              ),
            ),
          ],
        );
      }),
    );
  }
}
