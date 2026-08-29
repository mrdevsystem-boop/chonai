import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';

/// Screen: change-password (Phase 4, Authentication) — POST
/// /auth/change-password (authenticated). Closes the gap flagged for
/// Mobile: forgot/reset-password already existed, change-password did not.
class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});
  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _currentController = TextEditingController();
  final _newController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _loading = false;
  bool _done = false;
  String? _error;

  Future<void> _submit() async {
    setState(() => _error = null);
    if (_newController.text != _confirmController.text) {
      setState(() => _error = 'Mật khẩu xác nhận không khớp');
      return;
    }
    setState(() => _loading = true);
    try {
      await ApiClient.post('/auth/change-password', {
        'currentPassword': _currentController.text,
        'newPassword': _newController.text,
        'confirmPassword': _confirmController.text,
      });
      setState(() {
        _done = true;
        _currentController.clear();
        _newController.clear();
        _confirmController.clear();
      });
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Đổi mật khẩu')),
      body: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: _currentController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mật khẩu hiện tại', border: OutlineInputBorder()),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            TextField(
              controller: _newController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mật khẩu mới', helperText: 'Tối thiểu 8 ký tự', border: OutlineInputBorder()),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            TextField(
              controller: _confirmController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Xác nhận mật khẩu mới', border: OutlineInputBorder()),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: ChonaiSpacing.s16),
                child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
              ),
            if (_done)
              const Padding(
                padding: EdgeInsets.only(bottom: ChonaiSpacing.s16),
                child: Text('Đã đổi mật khẩu thành công.', style: TextStyle(color: ChonaiColors.statusSuccess)),
              ),
            ElevatedButton(
              onPressed: _loading ? null : _submit,
              child: Text(_loading ? 'Đang lưu...' : 'Đổi mật khẩu'),
            ),
          ],
        ),
      ),
    );
  }
}
