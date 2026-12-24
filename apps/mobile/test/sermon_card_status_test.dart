import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

import 'sermon_player_test_support.dart';
import 'sermons_tab_test_support.dart';

/// The list cards: which one plays or is paused, how much was listened, and
/// date, length and speaker that never get cut off.
void main() {
  // tab-sermon-N is titled "Tab sermon N"; the focus card is no SermonCard.
  Finder listCard(String id) => find.ancestor(
    of: find.text('Tab sermon ${id.split('-').last}'),
    matching: find.byType(SermonCard),
  );
  Finder inListCard(String id, Finder finder) =>
      find.descendant(of: listCard(id), matching: finder);

  testWidgets('the card of the sermon in the player says playing or paused', (
    tester,
  ) async {
    final engine = FakeSermonAudioEngine();
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(null, true),
      engine: engine,
    );

    await tester.tap(find.widgetWithText(FilledButton, 'Play'));
    await settleTab(tester);
    engine.emitPosition(const Duration(minutes: 2));
    await settleTab(tester);
    // In the recent view the sermon playing is the focus card's alone.
    expect(listCard('tab-sermon-0'), findsNothing);

    // A month lists it, marked.
    await tester.tap(find.byTooltip('Choose date range'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Jan'));
    await settleTab(tester);
    expect(inListCard('tab-sermon-0', find.text('Playing')), findsOneWidget);
    expect(inListCard('tab-sermon-1', find.text('Playing')), findsNothing);

    await tester.tap(find.byTooltip('Back to recent sermons'));
    await settleTab(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Pause'));
    await settleTab(tester);
    await tester.tap(find.byTooltip('Choose date range'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Jan'));
    await settleTab(tester);

    expect(inListCard('tab-sermon-0', find.text('Paused')), findsOneWidget);
    expect(inListCard('tab-sermon-0', find.text('Playing')), findsNothing);
  });

  testWidgets('a card with unfinished progress says how much was listened', (
    tester,
  ) async {
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      progress: MemoryProgressRepository(
        recentPlayed: 'tab-sermon-1',
        positions: {
          'tab-sermon-1': const Duration(minutes: 12),
          'tab-sermon-2': const Duration(minutes: 15, seconds: 40),
          // Under the resume minimum: nothing to say yet.
          'tab-sermon-3': const Duration(seconds: 3),
        },
      ),
    );
    // The sermon to continue is in the focus card, not repeated below.
    expect(listCard('tab-sermon-1'), findsNothing);
    await tester.scrollUntilVisible(listCard('tab-sermon-2'), 120);

    expect(
      inListCard('tab-sermon-2', find.text('Listened 15 min')),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(listCard('tab-sermon-3'), 120);
    expect(
      inListCard('tab-sermon-3', find.textContaining('Listened')),
      findsNothing,
    );
  });

  const longSermon = Sermon(
    id: 'long-meta',
    title: 'Hope that does not disappoint',
    speaker: 'Rev. Dr. Maximiliano Fernández-Castellanos de la Vega',
    date: '2026-09-27',
    series: 'Romans',
    primaryReference: 'Romans 8:18-30',
    duration: Duration(hours: 1, minutes: 5, seconds: 30),
    summary: 'A summary.',
    outline: [],
    references: [],
    audioUrl: 'https://example.com/long.mp3',
  );

  for (final (locale, scale) in [
    (const Locale('en'), 1.0),
    (const Locale('en'), 1.3),
    (const Locale('en'), 2.0),
    (const Locale('es'), 1.0),
    (const Locale('es'), 2.0),
  ]) {
    testWidgets('date, length and speaker fit on a narrow phone '
        '(${locale.languageCode}, text x$scale)', (tester) async {
      tester.view.physicalSize = const Size(360, 1400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        MaterialApp(
          locale: locale,
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: const [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: Scaffold(
            body: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: SermonCard(
                sermon: longSermon,
                onTap: () {},
                savedPosition: const Duration(minutes: 20),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      final card = tester.getRect(find.byType(SermonCard));
      final duration = find.text('1:05:30');
      expect(duration, findsOneWidget);
      expect(card.contains(tester.getRect(duration).topLeft), isTrue);
      expect(card.contains(tester.getRect(duration).bottomRight), isTrue);
      expect(
        tester.renderObject<RenderParagraph>(duration).didExceedMaxLines,
        isFalse,
      );
      // The speaker gets a line of its own, under date and length.
      final speaker = find.text(longSermon.speaker);
      expect(speaker, findsOneWidget);
      expect(
        tester.getRect(speaker).top,
        greaterThanOrEqualTo(tester.getRect(duration).bottom),
      );
      expect(
        tester.renderObject<RenderParagraph>(speaker).didExceedMaxLines,
        isFalse,
      );
    });
  }
}
