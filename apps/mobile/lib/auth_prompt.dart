import 'package:flutter/material.dart';
import 'screens/login_screen.dart';
import 'tokens.dart';

/// Phase 7B (Mobile public-first audit, Owner decision 2026-08-30):
/// "App opens to public Home/shell without forcing login... Protected
/// features require login." Mirrors Web's guest-state pattern
/// (apps/web/app/home/page.tsx's EmptyState + login link,
/// apps/web/lib/api.ts's `returnTo` redirect) as closely as Flutter's
/// stack-based Navigator allows: a screen that needs an account shows
/// this in place of its own data area (never its own AppBar/static
/// chrome — that stays mounted regardless, matching every screen's
/// existing loading/error pattern) instead of a raw `ApiException`
/// message. Tapping "Đăng nhập" pushes `LoginScreen(asGate: true)`; on
/// success it pops back here (the Flutter-idiomatic equivalent of Web's
/// `returnTo` — same feature, not reset to Home) and [onAuthenticated]
/// lets the caller retry its own load immediately, so the user continues
/// the exact action they started, per the Owner's flow: "Login required →
/// login → quay lại Family → Family Management hoạt động."
class AuthRequiredPrompt extends StatelessWidget {
  final String message;
  final VoidCallback onAuthenticated;
  const AuthRequiredPrompt({super.key, required this.message, required this.onAuthenticated});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(ChonaiSpacing.s24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(message, style: const TextStyle(color: ChonaiColors.textTertiary), textAlign: TextAlign.center),
            const SizedBox(height: ChonaiSpacing.s16),
            ElevatedButton(
              onPressed: () async {
                final result = await Navigator.of(context).push<bool>(
                  MaterialPageRoute(builder: (_) => const LoginScreen(asGate: true)),
                );
                if (result == true) onAuthenticated();
              },
              child: const Text('Đăng nhập'),
            ),
          ],
        ),
      ),
    );
  }
}
