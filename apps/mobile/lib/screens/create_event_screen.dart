import 'package:flutter/material.dart';
import '../api_client.dart';
import '../models.dart';
import '../tokens.dart';

/// Screen: createEvent (BottomSheet, route /calendar/create) — POST /calendar/events.
/// Uses Flutter's native DatePicker/TimePicker per COMPONENT_SPEC.md's platform note
/// ("native pickers" on Mobile — FINAL_AI_CODING_HANDOFF.md §9).
class CreateEventSheet extends StatefulWidget {
  final String familyId;
  const CreateEventSheet({super.key, required this.familyId});
  @override
  State<CreateEventSheet> createState() => _CreateEventSheetState();
}

class _CreateEventSheetState extends State<CreateEventSheet> {
  final _titleController = TextEditingController();
  DateTime _date = DateTime.now();
  TimeOfDay _time = const TimeOfDay(hour: 18, minute: 0);
  List<FamilyMember> _members = [];
  final Set<String> _selectedAttendeeIds = {};
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadMembers();
  }

  Future<void> _loadMembers() async {
    final data = await ApiClient.get('/families/${widget.familyId}/members');
    setState(() => _members = (data as List).map((e) => FamilyMember.fromJson(e)).toList());
  }

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final startAt = DateTime(_date.year, _date.month, _date.day, _time.hour, _time.minute).toUtc().toIso8601String();
      await ApiClient.post('/calendar/events', {
        'familyId': widget.familyId,
        'title': _titleController.text,
        'startAt': startAt,
        'attendeeIds': _selectedAttendeeIds.toList(),
      });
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
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Tạo sự kiện', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: ChonaiSpacing.s16),
            TextField(controller: _titleController, decoration: const InputDecoration(labelText: 'Tiêu đề', border: OutlineInputBorder())),
            const SizedBox(height: ChonaiSpacing.s16),
            Row(children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () async {
                    final picked = await showDatePicker(context: context, initialDate: _date, firstDate: DateTime.now(), lastDate: DateTime(2100));
                    if (picked != null) setState(() => _date = picked);
                  },
                  child: Text('${_date.day}/${_date.month}/${_date.year}'),
                ),
              ),
              const SizedBox(width: ChonaiSpacing.s12),
              Expanded(
                child: OutlinedButton(
                  onPressed: () async {
                    final picked = await showTimePicker(context: context, initialTime: _time);
                    if (picked != null) setState(() => _time = picked);
                  },
                  child: Text(_time.format(context)),
                ),
              ),
            ]),
            const SizedBox(height: ChonaiSpacing.s16),
            if (_members.isNotEmpty) ...[
              const Text('Người tham gia', style: TextStyle(fontWeight: FontWeight.w600)),
              for (final m in _members)
                CheckboxListTile(
                  value: _selectedAttendeeIds.contains(m.userId),
                  title: Text(m.displayName ?? m.phone),
                  onChanged: (checked) => setState(() {
                    if (checked == true) {
                      _selectedAttendeeIds.add(m.userId);
                    } else {
                      _selectedAttendeeIds.remove(m.userId);
                    }
                  }),
                ),
            ],
            if (_error != null) Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
            const SizedBox(height: ChonaiSpacing.s16),
            ElevatedButton(onPressed: _loading ? null : _submit, child: Text(_loading ? 'Đang tạo...' : 'Tạo')),
            const SizedBox(height: ChonaiSpacing.s24),
          ],
        ),
      ),
    );
  }
}
