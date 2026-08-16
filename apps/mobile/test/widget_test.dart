import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:chonai_mobile/main.dart';

void main() {
  testWidgets('shows the login screen when no session is stored', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const ChonaiApp());
    await tester.pumpAndSettle();

    expect(find.text('CHỌNAI'), findsOneWidget);
    expect(find.text('Gửi mã OTP'), findsOneWidget);
  });
}
