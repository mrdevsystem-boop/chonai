import 'package:flutter/material.dart';
import '../api_client.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import 'tasks_screen.dart';
import 'calendar_screen.dart';
import 'checklists_screen.dart';
import 'shopping_screen.dart';
import 'family_screen.dart';
import 'task_detail_screen.dart';

/// "Gia đình" tab body — a hub linking to the family sub-domains, per the
/// canonical nav (CHONAI_DESIGN_TO_CODE_PACKAGE.md §10: "Gia đình(home/
/// calendar/tasks/checklists/shopping/family)"). Slice 01 shipped this tab
/// as the member-list screen directly (a flat simplification); Slice 02
/// restructured it into this hub while preserving every Slice 01 screen
/// unchanged underneath.
///
/// Slice 05 Decision A (Option 2, literal canonical IA): `home` (the daily
/// family overview — today's tasks + unread notifications) is a SEPARATE
/// screen from the new top-level `trangChu` cross-pillar hub, and belongs
/// under "Gia đình", not as the top-level Trang chủ screen. This overview
/// section is that `home` screen's content (GET /tasks?due=today,
/// GET /notifications?unread=true — unchanged reads), now rendered at the
/// top of this hub instead of at NavShell index 0.
class FamilyHubScreen extends StatefulWidget {
  const FamilyHubScreen({super.key});
  @override
  State<FamilyHubScreen> createState() => _FamilyHubScreenState();
}

class _FamilyHubScreenState extends State<FamilyHubScreen> {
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
    setState(() => _error = null);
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
    final items = <(IconData, String, WidgetBuilder)>[
      (Icons.check_circle_outline, 'Nhiệm vụ', (_) => const TasksPushScreen()),
      (Icons.calendar_today_outlined, 'Calendar', (_) => const CalendarScreen()),
      (Icons.checklist_outlined, 'Checklists', (_) => const ChecklistsScreen()),
      (Icons.shopping_cart_outlined, 'Shopping', (_) => const ShoppingScreen()),
      (Icons.people_outline, 'Thành viên', (_) => const FamilyMembersPushScreen()),
    ];

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        children: [
          Text('Gia đình', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: ChonaiSpacing.s16),
          if (_error != null) Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
          if (_error == null && _family == null && _tasks == null) const Center(child: CircularProgressIndicator()),
          if (_error == null && _family == null && _tasks != null) const Text('Bạn chưa thuộc gia đình nào.'),
          if (_family != null) ...[
            Text('Tổng quan hôm nay', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: ChonaiSpacing.s8),
            if (_unreadCount > 0)
              Padding(
                padding: const EdgeInsets.only(bottom: ChonaiSpacing.s8),
                child: Text('$_unreadCount thông báo chưa đọc', style: const TextStyle(color: ChonaiColors.actionPrimary)),
              ),
            if (_tasks == null) const Center(child: CircularProgressIndicator()),
            if (_tasks != null && _tasks!.isEmpty)
              const Padding(padding: EdgeInsets.symmetric(vertical: ChonaiSpacing.s12), child: Text('Không có việc nào hôm nay.')),
            if (_tasks != null)
              for (final t in _tasks!)
                Card(
                  margin: const EdgeInsets.only(bottom: ChonaiSpacing.s8),
                  child: ListTile(
                    title: Text(t.title),
                    subtitle: Text(t.status),
                    onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TaskDetailScreen(taskId: t.id))),
                  ),
                ),
            const SizedBox(height: ChonaiSpacing.s16),
          ],
          for (final (icon, label, builder) in items)
            Card(
              margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
              child: ListTile(
                leading: Icon(icon, color: ChonaiColors.actionPrimary),
                title: Text(label),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: builder)),
              ),
            ),
        ],
      ),
    );
  }
}

/// Thin pushed wrapper around Slice 01's TasksScreenBody (originally a
/// NavShell tab body with no AppBar of its own).
class TasksPushScreen extends StatelessWidget {
  const TasksPushScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Nhiệm vụ')), body: const TasksScreenBody());
}

/// Thin pushed wrapper around Slice 01's FamilyScreenBody.
class FamilyMembersPushScreen extends StatelessWidget {
  const FamilyMembersPushScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Thành viên')), body: const FamilyScreenBody());
}
