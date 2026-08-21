import 'package:flutter/material.dart';
import '../api_client.dart';
import '../tokens.dart';
import 'business_screen.dart';
import 'coming_soon_screen.dart';
import 'family_hub_screen.dart';
import 'notifications_screen.dart';
import 'settings_screen.dart';

/// Screen: toi (Profile hub) — GET /auth/me + hub links (Mobile.dc.html
/// `is.toi` block). Gia đình/Doanh nghiệp/Thông báo/Cài đặt are real,
/// existing destinations; AI Memory/Preferences remain honest coming-soon
/// placeholders per the Slice 05 cross-pillar data rule (those pillars are
/// still PARTIALLY READY — never fabricated).
class ToiScreen extends StatefulWidget {
  const ToiScreen({super.key});
  @override
  State<ToiScreen> createState() => _ToiScreenState();
}

class _ToiScreenState extends State<ToiScreen> {
  Map<String, dynamic>? _me;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final me = await ApiClient.get('/auth/me') as Map<String, dynamic>;
      setState(() => _me = me);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    }
  }

  void _push(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final displayName = _me?['displayName'] as String? ?? _me?['phone'] as String? ?? '';
    final initials = displayName.isNotEmpty ? displayName.substring(0, 1).toUpperCase() : '?';

    final items = <(IconData, String, VoidCallback)>[
      (Icons.memory_outlined, 'AI Memory', () => _push(const ComingSoonScreen(title: 'AI Memory'))),
      (Icons.tune_outlined, 'Sở thích & thói quen', () => _push(const ComingSoonScreen(title: 'Sở thích & thói quen'))),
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
