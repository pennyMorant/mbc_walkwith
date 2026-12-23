import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/preference_system_section.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/study/domain/bible_translation.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'bible_translation_fixtures.dart';

void main() {
  final cases = <({Locale locale, String languageName})>[
    (locale: const Locale('en'), languageName: 'English'),
    (locale: const Locale('es'), languageName: 'Español'),
    (
      locale: const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hans'),
      languageName: '简体中文',
    ),
    (
      locale: const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
      languageName: '繁體中文',
    ),
  ];

  for (final testCase in cases) {
    testWidgets(
      'language preference shows ${testCase.languageName} instead of a code',
      (tester) async {
        await tester.pumpWidget(
          _app(
            locale: testCase.locale,
            child: PreferenceLanguageControl(
              locale: testCase.locale,
              translation: BibleTranslation.forContentLocale(
                contentLocaleFor(testCase.locale),
                testBundledTranslations,
              ),
              onOpenSettings: () {},
            ),
          ),
        );

        expect(find.textContaining(testCase.languageName), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }

  testWidgets('language preference resolves traditional Chinese regions', (
    tester,
  ) async {
    const locale = Locale('zh', 'TW');
    await tester.pumpWidget(
      _app(
        locale: locale,
        child: PreferenceLanguageControl(
          locale: locale,
          translation: BibleTranslation.forContentLocale(
            contentLocaleFor(locale),
            testBundledTranslations,
          ),
          onOpenSettings: () {},
        ),
      ),
    );

    expect(find.textContaining('繁體中文'), findsOneWidget);
  });

  testWidgets('notification permission hides implementation failures', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        locale: const Locale('en'),
        child: PreferenceNotificationPermissionControl(
          state: PushNotificationsState.initial.copyWith(
            lastError: StateError('permission service unavailable'),
          ),
          onPressed: () {},
        ),
      ),
    );

    expect(
      find.text(
        'Notification settings could not be updated. Please try again.',
      ),
      findsOneWidget,
    );
    expect(find.textContaining('permission service unavailable'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}

Widget _app({required Locale locale, required Widget child}) {
  return MaterialApp(
    locale: locale,
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    home: Scaffold(
      body: Padding(padding: const EdgeInsets.all(20), child: child),
    ),
  );
}
