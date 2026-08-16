import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';

/// Screen: taskDetail (route /tasks/:id) — GET /tasks/:id, POST start|complete|cancel.
/// Lifecycle (C8): TODO -> IN_PROGRESS -> COMPLETED; TODO/IN_PROGRESS ->
/// CANCELLED requires explicit confirmation. COMPLETED/CANCELLED are terminal.
class TaskDetailScreen extends StatefulWidget {
  final String taskId;
  const TaskDetailScreen({super.key, required this.taskId});
  @override
  State<TaskDetailScreen> createState() => _TaskDetailScreenState();
}

class _TaskDetailScreenState extends State<TaskDetailScreen> {
  Task? _task;
  String? _error;
  bool _busy = false;
  bool _confirmingCancel = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final data = await ApiClient.get('/tasks/${widget.taskId}');
      setState(() => _task = Task.fromJson(data));
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _transition(String action) async {
    setState(() => _busy = true);
    try {
      final data = await ApiClient.post('/tasks/${widget.taskId}/$action');
      setState(() {
        _task = Task.fromJson(data);
        _confirmingCancel = false;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_task?.title ?? 'Nhiệm vụ')),
      body: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Builder(builder: (context) {
          if (_error != null) return Text(_error!, style: const TextStyle(color: ChonaiColors.statusError));
          if (_task == null) return const Center(child: CircularProgressIndicator());
          final t = _task!;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Trạng thái: ${t.status}', style: const TextStyle(color: ChonaiColors.textSecondary)),
              const SizedBox(height: ChonaiSpacing.s16),
              if (t.status == 'TODO' || t.status == 'IN_PROGRESS')
                Wrap(spacing: ChonaiSpacing.s12, children: [
                  if (t.status == 'TODO')
                    ElevatedButton(onPressed: _busy ? null : () => _transition('start'), child: const Text('Bắt đầu')),
                  ElevatedButton(onPressed: _busy ? null : () => _transition('complete'), child: const Text('Hoàn thành')),
                  OutlinedButton(
                    onPressed: _busy ? null : () => setState(() => _confirmingCancel = true),
                    child: const Text('Hủy'),
                  ),
                ]),
              if (_confirmingCancel)
                Container(
                  margin: const EdgeInsets.only(top: ChonaiSpacing.s16),
                  padding: const EdgeInsets.all(ChonaiSpacing.s16),
                  decoration: BoxDecoration(border: Border.all(color: ChonaiColors.statusError), borderRadius: BorderRadius.circular(ChonaiRadius.md)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('Bạn có chắc muốn hủy nhiệm vụ này?'),
                    Row(children: [
                      TextButton(onPressed: _busy ? null : () => _transition('cancel'), child: const Text('Xác nhận hủy')),
                      TextButton(onPressed: () => setState(() => _confirmingCancel = false), child: const Text('Không')),
                    ]),
                  ]),
                ),
            ],
          );
        }),
      ),
    );
  }
}
