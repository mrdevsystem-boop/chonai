import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';

/// Screen: familySettings (sheet, route /family/settings) — PATCH/DELETE
/// /families/:familyId. Owner-only (C13), backend-enforced.
class FamilySettingsScreen extends StatefulWidget {
  final Family family;
  const FamilySettingsScreen({super.key, required this.family});
  @override
  State<FamilySettingsScreen> createState() => _FamilySettingsScreenState();
}

class _FamilySettingsScreenState extends State<FamilySettingsScreen> {
  late final _nameController = TextEditingController(text: widget.family.name);
  String? _error;
  bool _busy = false;
  bool _confirmingDelete = false;

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ApiClient.patch('/families/${widget.family.id}', {'name': _nameController.text});
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete() async {
    setState(() => _busy = true);
    try {
      await ApiClient.delete('/families/${widget.family.id}');
      if (!mounted) return;
      Navigator.of(context).popUntil((route) => route.isFirst);
    } on ApiException catch (e) {
      setState(() {
        _error = e.message;
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cài đặt gia đình')),
      body: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(controller: _nameController, decoration: const InputDecoration(border: OutlineInputBorder())),
            const SizedBox(height: ChonaiSpacing.s16),
            if (_error != null) Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
            ElevatedButton(onPressed: _busy ? null : _save, child: const Text('Lưu')),
            const SizedBox(height: ChonaiSpacing.s32),
            const Divider(),
            if (!_confirmingDelete)
              OutlinedButton(
                onPressed: _busy ? null : () => setState(() => _confirmingDelete = true),
                style: OutlinedButton.styleFrom(foregroundColor: ChonaiColors.statusError),
                child: const Text('Xóa gia đình'),
              )
            else
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Hành động này không thể hoàn tác. Bạn có chắc chắn?', style: TextStyle(color: ChonaiColors.statusError)),
                Row(children: [
                  TextButton(onPressed: _busy ? null : _delete, child: const Text('Xác nhận xóa')),
                  TextButton(onPressed: () => setState(() => _confirmingDelete = false), child: const Text('Hủy')),
                ]),
              ]),
          ],
        ),
      ),
    );
  }
}
