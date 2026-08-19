import 'package:flutter/material.dart';
import '../api_client.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import 'checklist_detail_screen.dart';
import 'create_checklist_screen.dart';

/// Screen: checklists (route /checklists) — GET /checklists.
class ChecklistsScreen extends StatefulWidget {
  const ChecklistsScreen({super.key});
  @override
  State<ChecklistsScreen> createState() => _ChecklistsScreenState();
}

class _ChecklistsScreenState extends State<ChecklistsScreen> {
  String? _familyId;
  List<Checklist>? _checklists;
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
      if (family == null) return;
      _familyId = family.id;
      final data = await ApiClient.get('/checklists?familyId=${family.id}');
      setState(() => _checklists = (data as List).map((e) => Checklist.fromJson(e)).toList());
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _openCreate() async {
    if (_familyId == null) return;
    final created = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, builder: (_) => CreateChecklistSheet(familyId: _familyId!));
    if (created == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Checklists')),
      floatingActionButton: _familyId == null ? null : FloatingActionButton(onPressed: _openCreate, child: const Icon(Icons.add)),
      body: Builder(builder: (context) {
        if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
        if (_checklists == null) return const Center(child: CircularProgressIndicator());
        if (_checklists!.isEmpty) return const Center(child: Text('Chưa có checklist nào.'));
        return RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            children: [
              for (final c in _checklists!)
                ListTile(
                  title: Text(c.title),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () async {
                    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChecklistDetailScreen(checklistId: c.id)));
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
