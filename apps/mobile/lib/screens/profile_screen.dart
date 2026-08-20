import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: profile (Mobile.dc.html `is.profile` block) — GET /auth/me,
/// PATCH /users/me. C3 (OPEN_ISSUES.md, APPROVED): displayName is editable;
/// phone is shown read-only (not part of the approved PATCH /users/me
/// scope). Avatar upload has no object-storage flow in this project (see
/// UpdateMeDto), so the avatar circle here shows initials only — no editable
/// avatar-URL field is exposed in this UI (documented Slice 05 deviation;
/// the API itself does still accept an `avatar` URL string).
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _nameController = TextEditingController();
  String _phone = '';
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _savedMessage;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final me = await ApiClient.get('/auth/me') as Map<String, dynamic>;
      setState(() {
        _nameController.text = (me['displayName'] as String?) ?? '';
        _phone = (me['phone'] as String?) ?? '';
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
      _savedMessage = null;
    });
    try {
      await ApiClient.patch('/users/me', {'displayName': _nameController.text.trim()});
      if (mounted) setState(() => _savedMessage = 'Đã lưu.');
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final initials = _nameController.text.isNotEmpty ? _nameController.text.substring(0, 1).toUpperCase() : '?';

    return Scaffold(
      appBar: AppBar(title: const Text('Hồ sơ')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(ChonaiSpacing.s16),
              children: [
                Center(
                  child: CircleAvatar(
                    radius: 40,
                    backgroundColor: ChonaiColors.actionSecondary,
                    child: Text(initials, style: const TextStyle(color: ChonaiColors.actionPrimary, fontWeight: FontWeight.bold, fontSize: 28)),
                  ),
                ),
                const SizedBox(height: ChonaiSpacing.s24),
                TextField(
                  controller: _nameController,
                  decoration: const InputDecoration(labelText: 'Tên', border: OutlineInputBorder()),
                ),
                const SizedBox(height: ChonaiSpacing.s16),
                TextField(
                  enabled: false,
                  controller: TextEditingController(text: _phone),
                  decoration: const InputDecoration(labelText: 'Số điện thoại', border: OutlineInputBorder()),
                ),
                const SizedBox(height: ChonaiSpacing.s24),
                if (_error != null) Padding(padding: const EdgeInsets.only(bottom: ChonaiSpacing.s12), child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError))),
                if (_savedMessage != null) Padding(padding: const EdgeInsets.only(bottom: ChonaiSpacing.s12), child: Text(_savedMessage!, style: const TextStyle(color: ChonaiColors.statusSuccess))),
                ElevatedButton(
                  onPressed: _saving ? null : _save,
                  child: Text(_saving ? 'Đang lưu...' : 'Lưu'),
                ),
              ],
            ),
    );
  }
}
