import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'otp_screen.dart';

/// Screen: login (route /login) — POST /auth/request-otp.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phoneController = TextEditingController();
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiClient.post('/auth/request-otp', {'phone': _phoneController.text});
      if (!mounted) return;
      Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => OtpScreen(phone: _phoneController.text)),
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
                controller: _phoneController,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Số điện thoại', border: OutlineInputBorder()),
              ),
              const SizedBox(height: ChonaiSpacing.s16),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: ChonaiSpacing.s16),
                  child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
                ),
              ElevatedButton(
                onPressed: _loading ? null : _submit,
                child: Text(_loading ? 'Đang gửi...' : 'Gửi mã OTP'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
