import 'package:flutter/material.dart';
import '../tokens.dart';
import 'tasks_screen.dart';
import 'calendar_screen.dart';
import 'checklists_screen.dart';
import 'shopping_screen.dart';
import 'family_screen.dart';

/// "Gia đình" tab body — a hub linking to the family sub-domains, per the
/// canonical nav (CHONAI_DESIGN_TO_CODE_PACKAGE.md §10: "Gia đình(home/
/// calendar/tasks/checklists/shopping/family)"). Slice 01 shipped this tab
/// as the member-list screen directly (a flat simplification); Slice 02
/// restructures it into this hub, per the user's explicit nav requirement,
/// while preserving every Slice 01 screen unchanged underneath.
class FamilyHubScreen extends StatelessWidget {
  const FamilyHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final items = <(IconData, String, WidgetBuilder)>[
      (Icons.check_circle_outline, 'Nhiệm vụ', (_) => const TasksPushScreen()),
      (Icons.calendar_today_outlined, 'Calendar', (_) => const CalendarScreen()),
      (Icons.checklist_outlined, 'Checklists', (_) => const ChecklistsScreen()),
      (Icons.shopping_cart_outlined, 'Shopping', (_) => const ShoppingScreen()),
      (Icons.people_outline, 'Thành viên', (_) => const FamilyMembersPushScreen()),
    ];

    return ListView(
      padding: const EdgeInsets.all(ChonaiSpacing.s16),
      children: [
        Text('Gia đình', style: Theme.of(context).textTheme.headlineSmall),
        const SizedBox(height: ChonaiSpacing.s16),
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
