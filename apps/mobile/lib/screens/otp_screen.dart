import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'home_screen.dart';

/// Screen: otp (route /otp) — POST /auth/verify-otp.
class OtpScreen extends StatefulWidget {
  final String phone;
  const OtpScreen({super.key, required this.phone});
  @override
  State<OtpScreen> createState() => _OtpScreenState();
}

class _OtpScreenState extends State<OtpScreen> {
  final _codeController = TextEditingController();
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ApiClient.post('/auth/verify-otp', {
        'phone': widget.phone,
        'code': _codeController.text,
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
      appBar: AppBar(title: const Text('Nhập mã OTP')),
      body: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Đã gửi tới ${widget.phone}', style: const TextStyle(color: ChonaiColors.textSecondary)),
            const SizedBox(height: ChonaiSpacing.s16),
            TextField(
              controller: _codeController,
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: const InputDecoration(labelText: 'Mã 6 số', border: OutlineInputBorder()),
            ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: ChonaiSpacing.s16),
                child: Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
              ),
            ElevatedButton(
              onPressed: _loading ? null : _submit,
              child: Text(_loading ? 'Đang xác thực...' : 'Xác thực'),
            ),
          ],
        ),
      ),
    );
  }
}
