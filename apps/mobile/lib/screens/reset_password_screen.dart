import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'login_screen.dart';

/// Screen: reset-password (AUTH V1, Owner decision 2026-08-23) — POST
/// /auth/reset-password.
class ResetPasswordScreen extends StatefulWidget {
  final String email;
  const ResetPasswordScreen({super.key, required this.email});
  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  late final _emailController = TextEditingController(text: widget.email);
  final _tokenController = TextEditingController();
  final _newPasswordController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _loading = false;
  bool _done = false;
  String? _error;

  Future<void> _submit() async {
    setState(() => _error = null);
    if (_newPasswordController.text != _confirmController.text) {
      setState(() => _error = 'Mật khẩu xác nhận không khớp');
      return;
    }
    setState(() => _loading = true);
    try {
      await ApiClient.post('/auth/reset-password', {
        'email': _emailController.text,
        'token': _tokenController.text,
        'newPassword': _newPasswordController.text,
        'confirmPassword': _confirmController.text,
      });
      setState(() => _done = true);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_done) {
      return Scaffold(
        appBar: AppBar(title: const Text('Đặt lại mật khẩu')),
        body: Padding(
          padding: const EdgeInsets.all(ChonaiSpacing.s24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Đặt lại mật khẩu thành công'),
              const SizedBox(height: ChonaiSpacing.s16),
              ElevatedButton(
                onPressed: () => Navigator.of(context).pushAndRemoveUntil(
                  MaterialPageRoute(builder: (_) => const LoginScreen()),
                  (route) => false,
                ),
                child: const Text('Đăng nhập'),
              ),
            ],
          ),
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Đặt lại mật khẩu')),
      body: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: _emailController,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Email', border: OutlineInputBorder()),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            TextField(
              controller: _tokenController,
              decoration: const InputDecoration(labelText: 'Mã đặt lại', border: OutlineInputBorder()),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            TextField(
              controller: _newPasswordController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mật khẩu mới', border: OutlineInputBorder()),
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
            ElevatedButton(
              onPressed: _loading ? null : _submit,
              child: Text(_loading ? 'Đang xử lý...' : 'Đặt lại mật khẩu'),
            ),
          ],
        ),
      ),
    );
  }
}
