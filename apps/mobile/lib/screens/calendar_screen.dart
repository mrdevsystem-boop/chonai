import 'package:flutter/material.dart';
import '../api_client.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import 'create_event_screen.dart';

/// Screen: calendar (route /calendar) — GET /calendar/events.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});
  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  String? _familyId;
  List<CalendarEvent>? _events;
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
      final data = await ApiClient.get('/calendar/events?familyId=${family.id}');
      setState(() => _events = (data as List).map((e) => CalendarEvent.fromJson(e)).toList());
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _openCreate() async {
    if (_familyId == null) return;
    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => CreateEventSheet(familyId: _familyId!),
    );
    if (created == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Lịch')),
      floatingActionButton: _familyId == null ? null : FloatingActionButton(onPressed: _openCreate, child: const Icon(Icons.add)),
      body: Builder(builder: (context) {
        if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
        if (_events == null) return const Center(child: CircularProgressIndicator());
        if (_events!.isEmpty) return const Center(child: Text('Chưa có sự kiện nào.'));
        return RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            children: [
              for (final e in _events!)
                ListTile(
                  title: Text(e.title),
                  subtitle: Text(DateTime.parse(e.startAt).toLocal().toString()),
                ),
            ],
          ),
        );
      }),
    );
  }
}
