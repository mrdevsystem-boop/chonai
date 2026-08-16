import 'package:flutter/material.dart';
import 'api_client.dart';
import 'screens/login_screen.dart';
import 'screens/home_screen.dart';
import 'screens/tasks_screen.dart';
import 'screens/family_screen.dart';
import 'screens/notifications_screen.dart';

/// Slice 01 navigation only (Trang chủ, Nhiệm vụ, Gia đình, Thông báo). The
/// full 5-tab bar (AI, Deal) is out of scope until later slices, per
/// IMPLEMENTATION_PLAN.md §35 Slice 05 — not built here so unbuilt pillars
/// aren't presented as if they existed.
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
    TasksScreenBody(),
    FamilyScreenBody(),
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
          NavigationDestination(icon: Icon(Icons.check_circle_outline), label: 'Nhiệm vụ'),
          NavigationDestination(icon: Icon(Icons.family_restroom_outlined), label: 'Gia đình'),
          NavigationDestination(icon: Icon(Icons.notifications_outlined), label: 'Thông báo'),
        ],
      ),
    );
  }
}
