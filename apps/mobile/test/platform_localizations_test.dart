import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/platform/platform_localizations.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

void main() {
  test('picks the language MaterialApp shows for the device languages', () {
    String title(List<Locale> locales) =>
        appLocalizationsFor(locales).readingPlanReminderTitle;

    expect(title(const [Locale('es', 'MX')]), 'Recordatorio diario de lectura');
    expect(
      title(const [
        Locale.fromSubtags(
          languageCode: 'zh',
          scriptCode: 'Hant',
          countryCode: 'TW',
        ),
      ]),
      '每日讀經提醒',
    );
    // A language the App does not have falls to the next preferred one.
    expect(
      title(const [Locale('fr'), Locale('en', 'US')]),
      'Daily reading reminder',
    );
  });

  testWidgets('follows the device languages each time it is read', (
    tester,
  ) async {
    late AppLocalizations Function() resolve;
    await tester.pumpWidget(
      ProviderScope(
        child: Consumer(
          builder: (context, ref, _) {
            resolve = ref.read(appLocalizationsResolverProvider);
            return const SizedBox.shrink();
          },
        ),
      ),
    );

    tester.platformDispatcher.localesTestValue = const [Locale('es')];
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);
    expect(
      resolve().readingPlanReminderTitle,
      'Recordatorio diario de lectura',
    );

    tester.platformDispatcher.localesTestValue = const [Locale('en')];
    expect(resolve().readingPlanReminderTitle, 'Daily reading reminder');
  });
}
