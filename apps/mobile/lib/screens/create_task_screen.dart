import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: createTask (sheet, route /tasks/create) — POST /tasks.
class CreateTaskScreen extends StatefulWidget {
  final String familyId;
  const CreateTaskScreen({super.key, required this.familyId});
  @override
  State<CreateTaskScreen> createState() => _CreateTaskScreenState();
}

class _CreateTaskScreenState extends State<CreateTaskScreen> {
  final _titleController = TextEditingController();
  bool _loading = false;
  String? _error; // editing/loading/error(preserves input) per screen spec

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiClient.post('/tasks', {'familyId': widget.familyId, 'title': _titleController.text});
      if (!mounted) return;
      Navigator.of(context).pop();
    } on ApiException catch (e) {
      setState(() => _error = e.message); // input preserved — controller untouched
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Tạo nhiệm vụ')),
      body: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(controller: _titleController, decoration: const InputDecoration(labelText: 'Tiêu đề', border: OutlineInputBorder())),
            const SizedBox(height: ChonaiSpacing.s16),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: ChonaiSpacing.s16),
                child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
              ),
            ElevatedButton(onPressed: _loading ? null : _submit, child: Text(_loading ? 'Đang tạo...' : 'Tạo')),
          ],
        ),
      ),
    );
  }
}
