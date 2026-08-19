import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: createChecklist (BottomSheet, route /checklists sheet) — POST /checklists.
class CreateChecklistSheet extends StatefulWidget {
  final String familyId;
  const CreateChecklistSheet({super.key, required this.familyId});
  @override
  State<CreateChecklistSheet> createState() => _CreateChecklistSheetState();
}

class _CreateChecklistSheetState extends State<CreateChecklistSheet> {
  final _titleController = TextEditingController();
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiClient.post('/checklists', {'familyId': widget.familyId, 'title': _titleController.text});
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
          const Text('Tạo checklist', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
          const SizedBox(height: ChonaiSpacing.s16),
          TextField(controller: _titleController, decoration: const InputDecoration(labelText: 'Tên checklist', border: OutlineInputBorder())),
          if (_error != null) Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
          const SizedBox(height: ChonaiSpacing.s16),
          ElevatedButton(onPressed: _loading ? null : _submit, child: Text(_loading ? 'Đang tạo...' : 'Tạo')),
          const SizedBox(height: ChonaiSpacing.s24),
        ],
      ),
    );
  }
}
