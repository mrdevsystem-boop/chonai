import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'home_screen.dart';
import 'register_screen.dart';
import 'forgot_password_screen.dart';

/// Screen: login (route /login) — AUTH V1 (Owner decision, 2026-08-23):
/// POST /auth/login (email + password), replacing phone/OTP as the primary
/// sign-in path. OTP infrastructure (otp_screen.dart, POST
/// /auth/request-otp|verify-otp) is preserved unchanged, just no longer
/// linked from this screen — see the Owner's canonical flow diagram.
///
/// Phase 7B (Mobile public-first audit): [asGate] distinguishes two call
/// sites. Default (`false`, unchanged): the app's own root entry point
/// (`main.dart`) or manual navigation — success resets the stack to
/// `HomeScreen`, as before. `true`: pushed on top of a protected screen by
/// `AuthRequiredPrompt` (a feature gate, not the app's entry point) —
/// success pops back to that screen (`Navigator.pop(context, true)`)
/// instead of resetting to Home, so the caller can retry its own load and
/// the user continues the exact feature they were trying to reach. This is
/// the Flutter-idiomatic equivalent of Web's `?returnTo=` query param.
class LoginScreen extends StatefulWidget {
  final bool asGate;
  const LoginScreen({super.key, this.asGate = false});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ApiClient.post('/auth/login', {
        'email': _emailController.text,
        'password': _passwordController.text,
      });
      await ApiClient.setTokens(data['accessToken'], data['refreshToken']);
      if (!mounted) return;
      if (widget.asGate) {
        Navigator.of(context).pop(true);
      } else {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const HomeScreen()),
          (route) => false,
        );
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(ChonaiSpacing.s24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('CHỌNAI', style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold)),
              const SizedBox(height: ChonaiSpacing.s24),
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
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: ChonaiSpacing.s16),
                  child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
                ),
              ElevatedButton(
                onPressed: _loading ? null : _submit,
                child: Text(_loading ? 'Đang đăng nhập...' : 'Đăng nhập'),
              ),
              const SizedBox(height: ChonaiSpacing.s16),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  TextButton(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const RegisterScreen()),
                    ),
                    child: const Text('Chưa có tài khoản? Đăng ký'),
                  ),
                  TextButton(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const ForgotPasswordScreen()),
                    ),
                    child: const Text('Quên mật khẩu?'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
