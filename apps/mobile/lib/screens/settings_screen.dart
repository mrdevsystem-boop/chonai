import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'login_screen.dart';
import 'ai_memory_screen.dart';
import 'profile_screen.dart';
import 'change_password_screen.dart';

/// Screen: settings (Mobile.dc.html `is.settings` block) — GET /auth/me
/// (via ProfileScreen), logout. "Thông báo đẩy" renders as a disabled
/// Switch — no real push-notification infrastructure exists in this
/// project, so it is shown per the approved layout but never wired to fake
/// behavior (documented Slice 05 deviation). Ngôn ngữ/Giao diện are static
/// info rows (no settings-change flow is in scope).
///
/// Local Product Completion Phase (2026-08-22): "AI & Quyền riêng tư" used
/// to push an honest ComingSoonScreen, but AI Memory (with its own privacy/
/// data-rights section) shipped as a real screen in Slice 08 — this entry
/// point had simply gone stale (LOCAL_PRODUCT_COMPLETION_READINESS_REPORT.md
/// §4) and now correctly repoints there instead of duplicating a second,
/// separately-reachable "AI Memory" link under Tôi with a fake placeholder.
class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  Future<void> _logout(BuildContext context) async {
    await ApiClient.clearTokens();
    if (!context.mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Cài đặt')),
      body: ListView(
        padding: const EdgeInsets.all(ChonaiSpacing.s16),
        children: [
          Card(
            child: ListTile(
              title: const Text('Xem hồ sơ'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProfileScreen())),
            ),
          ),
          const SizedBox(height: ChonaiSpacing.s12),
          Card(
            child: ListTile(
              title: const Text('Đổi mật khẩu'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ChangePasswordScreen())),
            ),
          ),
          const SizedBox(height: ChonaiSpacing.s12),
          Card(
            child: SwitchListTile(
              title: const Text('Thông báo đẩy'),
              value: false,
              onChanged: null,
            ),
          ),
          const SizedBox(height: ChonaiSpacing.s12),
          const Card(
            child: ListTile(title: Text('Ngôn ngữ'), trailing: Text('Tiếng Việt', style: TextStyle(color: ChonaiColors.textTertiary))),
          ),
          const SizedBox(height: ChonaiSpacing.s12),
          const Card(
            child: ListTile(title: Text('Giao diện'), trailing: Text('Hệ thống', style: TextStyle(color: ChonaiColors.textTertiary))),
          ),
          const SizedBox(height: ChonaiSpacing.s12),
          Card(
            child: ListTile(
              title: const Text('AI & Quyền riêng tư'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AiMemoryScreen())),
            ),
          ),
          const SizedBox(height: ChonaiSpacing.s24),
          OutlinedButton(
            style: OutlinedButton.styleFrom(
              foregroundColor: ChonaiColors.statusError,
              side: const BorderSide(color: ChonaiColors.statusError),
            ),
            onPressed: () => _logout(context),
            child: const Text('Đăng xuất'),
          ),
        ],
      ),
    );
  }
}
