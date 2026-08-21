import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:chonai_mobile/nav_shell.dart';

/// Slice 05 nav smoke test — verifies the canonical 5-tab bar, in the
/// canonical order (Trang chủ → AI → Deal → Gia đình → Tôi), per
/// Mobile.dc.html's SECTION_MAP/chrome:"tab" tags, FINAL_AI_CODING_
/// HANDOFF.md:121, CHONAI_DESIGN_TO_CODE_PACKAGE.md:174, and
/// IMPLEMENTATION_PLAN.md Slice 05's Deliverables line. An earlier version
/// of this test validated an incorrect 4-tab implementation (Deal omitted)
/// and therefore did not catch that canonical-IA violation — see
/// SLICE_05_IMPLEMENTATION_REPORT.md for the correction record.
///
/// This never depends on a live backend: each tab's screen body fetches
/// data asynchronously, but this test only inspects the synchronous first
/// frame after each tap, so it never waits on network I/O — same
/// discipline as the backend's "don't depend on live services in a unit
/// test" rule.
void main() {
  testWidgets('bottom nav has exactly the 5 canonical tabs, in canonical order, and switches selectedIndex on tap', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MaterialApp(home: NavShell()));
    await tester.pump();

    final destinations = tester.widgetList<NavigationDestination>(find.byType(NavigationDestination)).toList();
    final labels = destinations.map((d) => (d.label)).toList();
    expect(labels, ['Trang chủ', 'AI', 'Deal', 'Gia đình', 'Tôi']);

    // "Thông báo" (Notifications) must NOT be a top-level tab — it moved
    // into the Tôi hub per the canonical IA.
    expect(find.text('Thông báo'), findsNothing);

    final navBar = find.byType(NavigationBar);
    expect(tester.widget<NavigationBar>(navBar).selectedIndex, 0);

    await tester.tap(find.text('Deal'));
    await tester.pump();
    expect(tester.widget<NavigationBar>(navBar).selectedIndex, 2);
    // Deal (dealRadar, route /deal) now renders the real Slice 06 screen
    // (Owner Decision 1) — heading and status filter chips render on the
    // synchronous first frame, before the async GET /deal-radar/watchlist
    // call resolves, so this assertion never depends on network I/O.
    expect(find.text('Deal Radar'), findsOneWidget);
    expect(find.text('Đang có deal'), findsOneWidget);
    expect(find.text('Đang theo dõi'), findsOneWidget);

    await tester.tap(find.text('Gia đình'));
    await tester.pump();
    expect(tester.widget<NavigationBar>(navBar).selectedIndex, 3);

    await tester.tap(find.text('Tôi'));
    await tester.pump();
    expect(tester.widget<NavigationBar>(navBar).selectedIndex, 4);

    await tester.tap(find.text('AI'));
    await tester.pump();
    expect(tester.widget<NavigationBar>(navBar).selectedIndex, 1);
    // AiScreen owns its own AppBar/title regardless of its data-load state.
    expect(find.text('Trợ lý AI'), findsOneWidget);

    await tester.tap(find.text('Trang chủ'));
    await tester.pump();
    expect(tester.widget<NavigationBar>(navBar).selectedIndex, 0);
  });
}
