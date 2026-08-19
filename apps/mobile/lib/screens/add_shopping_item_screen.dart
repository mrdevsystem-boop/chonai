import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: addShoppingItem (BottomSheet, route /shopping sheet) — POST /shopping/lists/:id/items.
class AddShoppingItemSheet extends StatefulWidget {
  final String listId;
  const AddShoppingItemSheet({super.key, required this.listId});
  @override
  State<AddShoppingItemSheet> createState() => _AddShoppingItemSheetState();
}

class _AddShoppingItemSheetState extends State<AddShoppingItemSheet> {
  final _nameController = TextEditingController();
  final _quantityController = TextEditingController();
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiClient.post('/shopping/lists/${widget.listId}/items', {
        'name': _nameController.text,
        if (_quantityController.text.isNotEmpty) 'quantity': _quantityController.text,
      });
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom, left: ChonaiSpacing.s24, right: ChonaiSpacing.s24, top: ChonaiSpacing.s24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Thêm mục', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
          const SizedBox(height: ChonaiSpacing.s16),
          TextField(controller: _nameController, decoration: const InputDecoration(labelText: 'Tên mặt hàng', border: OutlineInputBorder())),
          const SizedBox(height: ChonaiSpacing.s12),
          TextField(controller: _quantityController, decoration: const InputDecoration(labelText: 'Số lượng (vd. 2 hộp)', border: OutlineInputBorder())),
          if (_error != null) Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
          const SizedBox(height: ChonaiSpacing.s16),
          ElevatedButton(onPressed: _loading ? null : _submit, child: Text(_loading ? 'Đang thêm...' : 'Thêm')),
          const SizedBox(height: ChonaiSpacing.s24),
        ],
      ),
    );
  }
}
