import 'package:flutter/material.dart';
import 'api_client.dart';
import 'screens/login_screen.dart';
import 'screens/trang_chu_screen.dart';
import 'screens/ai_screen.dart';
import 'screens/deal_radar_screen.dart';
import 'screens/family_hub_screen.dart';
import 'screens/toi_screen.dart';

/// Slice 05 Decision A (Option 2, literal canonical IA — do not invent
/// navigation beyond the canonical design) + the Slice 05 correction
/// confirmed by the Product/Architecture Owner: the canonical Mobile
/// bottom nav is exactly 5 tabs, in this order — Trang chủ / AI / Deal /
/// Gia đình / Tôi — per Mobile.dc.html's SECTION_MAP/chrome:"tab" tags,
/// FINAL_AI_CODING_HANDOFF.md:121 ("Bottom navigation: Trang chủ · AI ·
/// Deal · Gia đình · Tôi (5 tabs)"), CHONAI_DESIGN_TO_CODE_PACKAGE.md:174,
/// and IMPLEMENTATION_PLAN.md Slice 05's own Deliverables line ("Fully
/// navigable 5-tab Mobile shell... with Deal/Business/Shopping/AI-Memory
/// sections visibly present but honestly marked not-yet-implemented until
/// Slices 06-08 land"). An earlier version of this file omitted the Deal
/// tab entirely based on a misreading of the Frontend bullet alone — see
/// SLICE_05_IMPLEMENTATION_REPORT.md for the correction record. Deal
/// (`dealRadar`, route /deal) renders an honest coming-soon placeholder
/// only (`DealRadarScreen`) — no real Deal Radar functionality.
/// "Thông báo" is REMOVED as a top-level tab (never part of the canonical
/// nav) — reachable from the Tôi hub instead, per Mobile.dc.html's
/// `is.toi` block.
class NavShell extends StatefulWidget {
  final int initialIndex;
  const NavShell({super.key, this.initialIndex = 0});

  @override
  State<NavShell> createState() => _NavShellState();
}

class _NavShellState extends State<NavShell> {
  late int _index = widget.initialIndex;

  static const _screens = [
    TrangChuScreen(),
    AiScreen(),
    DealRadarScreen(),
    FamilyHubScreen(),
    ToiScreen(),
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
          NavigationDestination(icon: Icon(Icons.local_offer_outlined), label: 'Deal'),
          NavigationDestination(icon: Icon(Icons.family_restroom_outlined), label: 'Gia đình'),
          NavigationDestination(icon: Icon(Icons.person_outline), label: 'Tôi'),
        ],
      ),
    );
  }
}
