import 'package:flutter/material.dart';
import '../api_client.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import '../nav_shell.dart';
import 'task_detail_screen.dart';

/// Top-level route wrapper (pushed after login) — hosts the bottom-nav shell.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});
  @override
  Widget build(BuildContext context) => const NavShell(initialIndex: 0);
}

/// Screen: home — GET /tasks?due=today, GET /notifications?unread=true.
class HomeScreenBody extends StatefulWidget {
  const HomeScreenBody({super.key});
  @override
  State<HomeScreenBody> createState() => _HomeScreenBodyState();
}

class _HomeScreenBodyState extends State<HomeScreenBody> {
  Family? _family;
  List<Task>? _tasks;
  int _unreadCount = 0;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final family = await fetchCurrentFamily();
      if (family == null) {
        setState(() => _family = null);
        return;
      }
      final results = await Future.wait([
        ApiClient.get('/tasks?familyId=${family.id}&due=today'),
        ApiClient.get('/notifications?unread=true'),
      ]);
      setState(() {
        _family = family;
        _tasks = (results[0] as List).map((e) => Task.fromJson(e)).toList();
        _unreadCount = (results[1] as List).length;
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
    if (_family == null && _tasks == null) return const Center(child: CircularProgressIndicator());
    if (_family == null) return const Center(child: Text('Bạn chưa thuộc gia đình nào.'));
    if (_tasks == null) return const Center(child: CircularProgressIndicator());

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        children: [
          Text('Trang chủ', style: Theme.of(context).textTheme.headlineSmall),
          if (_unreadCount > 0)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: ChonaiSpacing.s8),
              child: Text('$_unreadCount thông báo chưa đọc', style: const TextStyle(color: ChonaiColors.actionPrimary)),
            ),
          if (_tasks!.isEmpty) const Padding(padding: EdgeInsets.all(ChonaiSpacing.s24), child: Text('Không có việc nào hôm nay.')),
          for (final t in _tasks!)
            ListTile(
              title: Text(t.title),
              subtitle: Text(t.status),
              onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TaskDetailScreen(taskId: t.id))),
            ),
        ],
      ),
    );
  }
}
