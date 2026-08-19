import 'package:flutter/material.dart';
import 'api_client.dart';
import 'screens/login_screen.dart';
import 'screens/home_screen.dart';
import 'screens/ai_screen.dart';
import 'screens/family_hub_screen.dart';
import 'screens/notifications_screen.dart';

/// Slice 02 nav restructure: Nhiệm vụ/Calendar/Checklists/Shopping/Thành
/// viên now nest under a "Gia đình" hub tab (FamilyHubScreen) instead of
/// Tasks and Family each being their own flat top-level tab — per the
/// canonical IA (CHONAI_DESIGN_TO_CODE_PACKAGE.md §10: "Gia đình(home/
/// calendar/tasks/checklists/shopping/family)"). Trang chủ and Thông báo
/// remain top-level, unchanged from Slice 01.
/// Slice 04 adds "AI" as its own top-level tab (per the canonical 5-tab bar:
/// Trang chủ/AI/Deal/Gia đình/Tôi) — Deal and Tôi remain out of scope until
/// later slices per IMPLEMENTATION_PLAN.md §35, not built here so unbuilt
/// pillars aren't presented as if they existed.
class NavShell extends StatefulWidget {
  final int initialIndex;
  const NavShell({super.key, this.initialIndex = 0});

  @override
  State<NavShell> createState() => _NavShellState();
}

class _NavShellState extends State<NavShell> {
  late int _index = widget.initialIndex;

  static const _screens = [
    HomeScreenBody(),
    AiScreen(),
    FamilyHubScreen(),
    NotificationsScreenBody(),
  ];

  Future<void> _logout() async {
    await ApiClient.clearTokens();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('CHỌNAI'),
        actions: [IconButton(icon: const Icon(Icons.logout), onPressed: _logout)],
      ),
      body: _screens[_index],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Trang chủ'),
          NavigationDestination(icon: Icon(Icons.smart_toy_outlined), label: 'AI'),
          NavigationDestination(icon: Icon(Icons.family_restroom_outlined), label: 'Gia đình'),
          NavigationDestination(icon: Icon(Icons.notifications_outlined), label: 'Thông báo'),
        ],
      ),
    );
  }
}
