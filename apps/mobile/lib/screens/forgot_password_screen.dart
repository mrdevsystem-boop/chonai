import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'reset_password_screen.dart';

/// Screen: forgot-password (AUTH V1, Owner decision 2026-08-23) — POST
/// /auth/forgot-password. No email provider is configured (same situation
/// as OTP's SMS gateway — see backend AuthService.forgotPassword's doc
/// comment), so this always shows a generic message and, for LOCAL
/// development only, links to ResetPasswordScreen where the token is
/// entered by hand (a developer reads it via `redis-cli GET auth:reset:EMAIL`,
/// exactly like a local OTP code).
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});
  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _emailController = TextEditingController();
  bool _loading = false;
  bool _sent = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiClient.post('/auth/forgot-password', {'email': _emailController.text});
      setState(() => _sent = true);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_sent) {
      return Scaffold(
        appBar: AppBar(title: const Text('Kiểm tra email')),
        body: Padding(
          padding: const EdgeInsets.all(ChonaiSpacing.s24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Nếu ${_emailController.text} có tài khoản, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. '
                '(LOCAL: chưa cấu hình gửi email thật — xem README để lấy mã đặt lại từ Redis.)',
                style: const TextStyle(color: ChonaiColors.textSecondary),
              ),
              const SizedBox(height: ChonaiSpacing.s16),
              ElevatedButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => ResetPasswordScreen(email: _emailController.text)),
                ),
                child: const Text('Tôi có mã đặt lại'),
              ),
            ],
          ),
        ),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Quên mật khẩu?')),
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
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: ChonaiSpacing.s16),
                child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
              ),
            ElevatedButton(
              onPressed: _loading ? null : _submit,
              child: Text(_loading ? 'Đang gửi...' : 'Gửi hướng dẫn đặt lại'),
            ),
          ],
        ),
      ),
    );
  }
}
