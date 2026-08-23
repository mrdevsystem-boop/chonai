import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:chonai_mobile/main.dart';

void main() {
  testWidgets('shows the login screen when no session is stored', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const ChonaiApp());
    await tester.pumpAndSettle();

    // AUTH V1 (2026-08-23): login screen is now email+password, not
    // phone/OTP — see LoginScreen's own doc comment.
    expect(find.text('CHỌNAI'), findsOneWidget);
    expect(find.text('Đăng nhập'), findsOneWidget);
    expect(find.text('Chưa có tài khoản? Đăng ký'), findsOneWidget);
    expect(find.text('Quên mật khẩu?'), findsOneWidget);
  });
}
