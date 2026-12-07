import 'package:flutter_test/flutter_test.dart';
import 'package:novara_driver/main.dart';

void main() {
  testWidgets('Novara Driver app renders login and toggles registration', (WidgetTester tester) async {
    await tester.pumpWidget(const NovaraDriverApp());

    expect(find.text('NOVARA DRIVER'), findsOneWidget);
    expect(find.text('Sign In to Driver App'), findsOneWidget);

    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();

    expect(find.text('Create Driver Account'), findsOneWidget);
    expect(find.text('Full Name'), findsOneWidget);
  });
}
