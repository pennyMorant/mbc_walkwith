import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/application/bible_search_provider.dart';
import 'package:mbc_walkwith/features/bible/application/bible_text_providers.dart';
import 'package:mbc_walkwith/features/bible/presentation/bible_search_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'bible_translation_fixtures.dart';

void main() {
  testWidgets('Bible search hides technical errors and retries the query', (
    tester,
  ) async {
    var searchCount = 0;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          bibleTranslationsProvider.overrideWith(
            (ref) async => testBundledTranslations,
          ),
          bibleSearchProvider.overrideWith((ref, request) async {
            searchCount += 1;
            throw StateError('private database detail');
          }),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const BibleSearchPage(),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField), 'grace');
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pumpAndSettle();

    expect(searchCount, 1);
    expect(find.text('Search failed'), findsOneWidget);
    expect(
      find.text('Bible search could not be completed. Please try again.'),
      findsOneWidget,
    );
    expect(find.textContaining('private database detail'), findsNothing);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(searchCount, 2);
  });
}
