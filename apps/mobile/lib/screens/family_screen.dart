import 'package:flutter/material.dart';
import '../api_client.dart';
import '../current_family.dart';
import '../models.dart';
import '../tokens.dart';
import 'family_settings_screen.dart';

/// Screen: family (route /family) — GET /families/:familyId/members, POST invitations.
/// C14: OWNER/ADMIN see the invite form; MEMBER sees the list only. Backend
/// re-checks independently of what this UI shows (§15).
class FamilyScreenBody extends StatefulWidget {
  const FamilyScreenBody({super.key});
  @override
  State<FamilyScreenBody> createState() => _FamilyScreenBodyState();
}

class _FamilyScreenBodyState extends State<FamilyScreenBody> {
  Family? _family;
  List<FamilyMember>? _members;
  String? _error;
  String? _myUserId;
  final _inviteController = TextEditingController();
  String? _inviteStatus;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final me = await ApiClient.get('/auth/me');
      final family = await fetchCurrentFamily();
      if (family == null) {
        setState(() => _family = null);
        return;
      }
      final members = await ApiClient.get('/families/${family.id}/members');
      setState(() {
        _myUserId = me['id'];
        _family = family;
        _members = (members as List).map((e) => FamilyMember.fromJson(e)).toList();
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _invite() async {
    if (_family == null) return;
    setState(() => _inviteStatus = null);
    try {
      await ApiClient.post('/families/${_family!.id}/invitations', {'phone': _inviteController.text});
      setState(() => _inviteStatus = 'Đã gửi lời mời.');
      _inviteController.clear();
    } on ApiException catch (e) {
      setState(() => _inviteStatus = e.message);
    }
  }

  Future<void> _changeRole(FamilyMember member, String role) async {
    if (_family == null) return;
    try {
      await ApiClient.patch('/families/${_family!.id}/members/${member.id}', {'role': role});
      _load();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  Future<void> _removeMember(FamilyMember member) async {
    if (_family == null) return;
    final confirmed = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Xóa thành viên?'),
            content: Text('Xóa ${member.displayName ?? member.phone} khỏi gia đình?'),
            actions: [
              TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Hủy')),
              TextButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Xóa')),
            ],
          ),
        ) ??
        false;
    if (!confirmed) return;
    try {
      await ApiClient.delete('/families/${_family!.id}/members/${member.id}');
      _load();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Center(child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)));
    if (_members == null && _family == null) return const Center(child: CircularProgressIndicator());
    if (_family == null) return const Center(child: Text('Bạn chưa thuộc gia đình nào.'));

    final myMembership = _members?.cast<FamilyMember?>().firstWhere((m) => m!.userId == _myUserId, orElse: () => null);
    final myRole = myMembership?.role;
    final canInvite = myRole == 'OWNER' || myRole == 'ADMIN';

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(_family!.name, style: Theme.of(context).textTheme.headlineSmall),
              if (myRole == 'OWNER')
                TextButton(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => FamilySettingsScreen(family: _family!))),
                  child: const Text('Cài đặt'),
                ),
            ],
          ),
          if (_members == null) const Center(child: CircularProgressIndicator()),
          if (_members != null)
            for (final m in _members!)
              ListTile(
                title: Text(m.displayName ?? m.phone),
                subtitle: Text(m.phone),
                trailing: canInvite && m.role != 'OWNER'
                    ? Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          DropdownButton<String>(
                            value: m.role,
                            underline: const SizedBox.shrink(),
                            items: const [
                              DropdownMenuItem(value: 'ADMIN', child: Text('ADMIN')),
                              DropdownMenuItem(value: 'MEMBER', child: Text('MEMBER')),
                            ],
                            onChanged: (role) {
                              if (role != null && role != m.role) _changeRole(m, role);
                            },
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline, color: ChonaiColors.statusError),
                            onPressed: () => _removeMember(m),
                          ),
                        ],
                      )
                    : Text(m.role, style: const TextStyle(color: ChonaiColors.actionPrimary, fontWeight: FontWeight.bold)),
              ),
          if (canInvite) ...[
            const Divider(),
            TextField(controller: _inviteController, decoration: const InputDecoration(labelText: 'Số điện thoại mời')),
            const SizedBox(height: ChonaiSpacing.s8),
            ElevatedButton(onPressed: _invite, child: const Text('Mời')),
            if (_inviteStatus != null) Text(_inviteStatus!),
          ],
        ],
      ),
    );
  }
}
