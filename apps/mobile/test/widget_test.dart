import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:chonai_mobile/main.dart';

/// Phase 7B (Mobile public-first audit, Owner decision 2026-08-30): this
/// test previously asserted "no session → LoginScreen", which was the
/// exact entry-point gate the Owner's decision reverses — "App opens to
/// public Home/shell without forcing login." Updated to assert the new,
/// now-canonical behavior instead of the superseded one, mirroring the
/// same correction already made and live-verified on Web's root
/// `page.tsx`. Not a weakened test: it still asserts the app never shows a
/// blank/broken screen for a guest, just the correct target (the public
/// shell's guest CTA, not a login wall).
void main() {
  testWidgets('shows the public Home shell (not a login wall) when no session is stored', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const ChonaiApp());
    await tester.pumpAndSettle();

    // The 5-tab bottom nav (NavShell/HomeScreen) renders directly — proves
    // the app did NOT redirect to LoginScreen just because no token exists.
    // (The register/forgot-password links only exist on LoginScreen itself
    // — their absence here is the actual proof no login wall was forced.)
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('Trang chủ'), findsWidgets);
    expect(find.text('Chưa có tài khoản? Đăng ký'), findsNothing);

    // Trang chủ (tab 0, the public entry point) shows its own guest CTA —
    // not a raw error, not an infinite spinner, not the logged-in "Bạn
    // chưa thuộc gia đình nào." copy (that's for an authenticated user
    // with zero families, a different state — see trang_chu_screen.dart).
    expect(find.text('Đăng nhập để xem việc, sự kiện và gợi ý dành riêng cho gia đình bạn.'), findsOneWidget);
    expect(find.text('Bạn chưa thuộc gia đình nào.'), findsNothing);

    // The guest CTA's own "Đăng nhập" button pushes the real LoginScreen —
    // confirms the gate still exists, just at the point of need instead of
    // at the app's entry point.
    await tester.tap(find.widgetWithText(ElevatedButton, 'Đăng nhập'));
    await tester.pumpAndSettle();
    expect(find.text('Chưa có tài khoản? Đăng ký'), findsOneWidget);
    expect(find.text('Quên mật khẩu?'), findsOneWidget);
  });
}
