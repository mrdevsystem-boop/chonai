import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'home_screen.dart';

/// Screen: register (AUTH V1, Owner decision 2026-08-23) — POST
/// /auth/register (email + password + confirmPassword + agree-to-terms).
/// Success auto-logs in and lands on Home, per the Owner's canonical flow.
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});
  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _agreed = false;
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() => _error = null);
    if (_passwordController.text != _confirmController.text) {
      setState(() => _error = 'Mật khẩu xác nhận không khớp');
      return;
    }
    if (!_agreed) {
      setState(() => _error = 'Bạn cần đồng ý với Điều khoản sử dụng');
      return;
    }
    setState(() => _loading = true);
    try {
      final data = await ApiClient.post('/auth/register', {
        'email': _emailController.text,
        'password': _passwordController.text,
        'confirmPassword': _confirmController.text,
      });
      await ApiClient.setTokens(data['accessToken'], data['refreshToken']);
      if (!mounted) return;
      Navigator.of(context).pushAndRemoveUntil(
        MaterialPageRoute(builder: (_) => const HomeScreen()),
        (route) => false,
      );
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Đăng ký')),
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
              controller: _passwordController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Mật khẩu', border: OutlineInputBorder()),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            TextField(
              controller: _confirmController,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Xác nhận mật khẩu', border: OutlineInputBorder()),
            ),
            const SizedBox(height: ChonaiSpacing.s16),
            Row(
              children: [
                Checkbox(value: _agreed, onChanged: (v) => setState(() => _agreed = v ?? false)),
                const Expanded(child: Text('Tôi đồng ý với Điều khoản sử dụng')),
              ],
            ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: ChonaiSpacing.s16),
                child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
              ),
            ElevatedButton(
              onPressed: _loading ? null : _submit,
              child: Text(_loading ? 'Đang tạo tài khoản...' : 'Đăng ký'),
            ),
          ],
        ),
      ),
    );
  }
}
