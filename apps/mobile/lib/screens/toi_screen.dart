import 'package:flutter/material.dart';
import '../api_client.dart';
import '../auth_prompt.dart';
import '../tokens.dart';
import 'ai_memory_screen.dart';
import 'business_screen.dart';
import 'family_hub_screen.dart';
import 'notifications_screen.dart';
import 'preferences_screen.dart';
import 'settings_screen.dart';

/// Screen: toi (Profile hub) — GET /auth/me + hub links (Mobile.dc.html
/// `is.toi` block). All six links are now real destinations — AI
/// Memory/Preferences (Slice 08) replace the last two Coming Soon
/// placeholders from Slice 05.
class ToiScreen extends StatefulWidget {
  const ToiScreen({super.key});
  @override
  State<ToiScreen> createState() => _ToiScreenState();
}

class _ToiScreenState extends State<ToiScreen> {
  Map<String, dynamic>? _me;
  bool _needsAuth = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// Phase 7B (Mobile public-first audit): "Tôi" (Profile) is inherently
  /// account identity — there's no meaningful guest version of this screen
  /// (an empty avatar/name with a settings-links list would just be
  /// confusing), so a guest's 401 gates the whole tab, same treatment as
  /// AI/Deal/Family.
  Future<void> _load() async {
    setState(() => _needsAuth = false);
    try {
      final me = await ApiClient.get('/auth/me') as Map<String, dynamic>;
      setState(() => _me = me);
    } on ApiException catch (e) {
      setState(() {
        if (e.code == 'UNAUTHORIZED') {
          _needsAuth = true;
        } else {
          _error = e.message;
        }
      });
    }
  }

  void _push(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    if (_needsAuth) {
      return Center(
        child: AuthRequiredPrompt(message: 'Đăng nhập để xem hồ sơ của bạn.', onAuthenticated: _load),
      );
    }
    final displayName = _me?['displayName'] as String? ?? _me?['phone'] as String? ?? '';
    final initials = displayName.isNotEmpty ? displayName.substring(0, 1).toUpperCase() : '?';

    final items = <(IconData, String, VoidCallback)>[
      (Icons.memory_outlined, 'AI Memory', () => _push(const AiMemoryScreen())),
      (Icons.tune_outlined, 'Sở thích & thói quen', () => _push(const PreferencesScreen())),
      (Icons.family_restroom_outlined, 'Gia đình', () => _push(const _FamilyHubPushScreen())),
      (Icons.storefront_outlined, 'Doanh nghiệp', () => _push(const BusinessScreen())),
      (Icons.notifications_outlined, 'Thông báo', () => _push(const _NotificationsPushScreen())),
      (Icons.settings_outlined, 'Cài đặt', () => _push(const SettingsScreen())),
    ];

    return ListView(
      padding: const EdgeInsets.all(ChonaiSpacing.s16),
      children: [
        Row(
          children: [
            CircleAvatar(
              radius: 28,
              backgroundColor: ChonaiColors.actionSecondary,
              child: Text(initials, style: const TextStyle(color: ChonaiColors.actionPrimary, fontWeight: FontWeight.bold, fontSize: 20)),
            ),
            const SizedBox(width: ChonaiSpacing.s16),
            Expanded(
              child: Text(
                displayName.isNotEmpty ? displayName : 'Tôi',
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
          ],
        ),
        const SizedBox(height: ChonaiSpacing.s8),
        if (_error != null) Text(_error!, style: const TextStyle(color: ChonaiColors.statusError)),
        const SizedBox(height: ChonaiSpacing.s16),
        for (final (icon, label, onTap) in items)
          Card(
            margin: const EdgeInsets.only(bottom: ChonaiSpacing.s12),
            child: ListTile(
              leading: Icon(icon, color: ChonaiColors.actionPrimary),
              title: Text(label),
              trailing: const Icon(Icons.chevron_right),
              onTap: onTap,
            ),
          ),
      ],
    );
  }
}

class _FamilyHubPushScreen extends StatelessWidget {
  const _FamilyHubPushScreen();
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Gia đình')), body: const FamilyHubScreen());
}

class _NotificationsPushScreen extends StatelessWidget {
  const _NotificationsPushScreen();
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Thông báo')), body: const NotificationsScreenBody());
}
