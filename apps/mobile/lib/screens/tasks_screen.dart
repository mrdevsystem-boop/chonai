import 'package:flutter/material.dart';
import '../api_client.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import 'task_detail_screen.dart';
import 'create_task_screen.dart';

/// Screen: tasks (route /tasks) — GET /tasks.
class TasksScreenBody extends StatefulWidget {
  const TasksScreenBody({super.key});
  @override
  State<TasksScreenBody> createState() => _TasksScreenBodyState();
}

class _TasksScreenBodyState extends State<TasksScreenBody> {
  Family? _family;
  List<Task>? _tasks;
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
      if (family == null) {
        setState(() => _family = null);
        return;
      }
      final tasks = await ApiClient.get('/tasks?familyId=${family.id}');
      setState(() {
        _family = family;
        _tasks = (tasks as List).map((e) => Task.fromJson(e)).toList();
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      floatingActionButton: _family == null
          ? null
          : FloatingActionButton(
              onPressed: () async {
                await Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => CreateTaskScreen(familyId: _family!.id)),
                );
                _load();
              },
              child: const Icon(Icons.add),
            ),
      body: Builder(builder: (context) {
        if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
        if (_tasks == null) return const Center(child: CircularProgressIndicator());
        if (_tasks!.isEmpty) return const Center(child: Text('Chưa có nhiệm vụ nào.'));
        return RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            children: [
              for (final t in _tasks!)
                ListTile(
                  title: Text(t.title),
                  subtitle: Text(t.status),
                  onTap: () async {
                    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TaskDetailScreen(taskId: t.id)));
                    _load();
                  },
                ),
            ],
          ),
        );
      }),
    );
  }
}
