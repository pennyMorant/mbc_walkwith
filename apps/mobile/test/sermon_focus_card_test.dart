import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_list_actions.dart';
import 'package:mbc_walkwith/features/sermons/data/player/sermon_audio_engine.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_focus_card.dart';

import 'sermon_player_test_support.dart';
import 'sermons_tab_test_support.dart';

/// The focus card above the recent sermons: which sermon, which state, and
/// the one button that plays it through the player session.
void main() {
  final card = find.byType(SermonFocusCard);
  Finder inCard(Finder finder) => find.descendant(of: card, matching: finder);
  Finder cardButton(String label) =>
      inCard(find.widgetWithText(FilledButton, label));

  testWidgets('no recent play: the latest sermon, to play', (tester) async {
    await pumpSermonsTab(tester, repository: RecordingSermonsRepository());

    expect(inCard(find.text('Latest sermon')), findsOneWidget);
    expect(inCard(find.text('Tab sermon 0')), findsOneWidget);
    expect(inCard(find.text('Romans 8:0')), findsOneWidget);
    expect(inCard(find.text('Pastor 0')), findsOneWidget);
    expect(inCard(find.text('40:00')), findsOneWidget);
    expect(cardButton('Play'), findsOneWidget);
    expect(find.bySemanticsLabel('Play Tab sermon 0'), findsOneWidget);
    // No progress yet, and nothing plays on its own.
    expect(inCard(find.byType(LinearProgressIndicator)), findsNothing);
  });

  testWidgets('an unfinished recent play: continue where it stopped', (
    tester,
  ) async {
    final engine = FakeSermonAudioEngine();
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      engine: engine,
      progress: MemoryProgressRepository(
        recentPlayed: 'tab-sermon-2',
        positions: {'tab-sermon-2': const Duration(minutes: 15)},
      ),
    );

    expect(inCard(find.text('Continue listening')), findsOneWidget);
    expect(inCard(find.text('Tab sermon 2')), findsOneWidget);
    expect(inCard(find.text('15:00 / 40:00')), findsOneWidget);
    expect(cardButton('Continue'), findsOneWidget);
    expect(engine.playCount, 0);
  });

  testWidgets('playing, then paused, from the same button', (tester) async {
    final engine = FakeSermonAudioEngine();
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      engine: engine,
    );
    final buttonRect = tester.getRect(cardButton('Play'));

    await tester.tap(cardButton('Play'));
    await settleTab(tester);

    expect(engine.lastSource?.id, 'tab-sermon-0');
    expect(engine.playCount, 1);
    expect(inCard(find.text('Playing')), findsOneWidget);
    expect(cardButton('Pause'), findsOneWidget);
    expect(find.bySemanticsLabel('Pause Tab sermon 0'), findsOneWidget);
    // The button keeps its place and size; only its label changes.
    expect(tester.getRect(cardButton('Pause')), buttonRect);

    engine.emitPosition(const Duration(minutes: 3));
    await tester.pump();
    await tester.pump();
    expect(inCard(find.text('3:00 / 40:00')), findsOneWidget);

    await tester.tap(cardButton('Pause'));
    await settleTab(tester);

    expect(engine.pauseCount, 1);
    expect(inCard(find.text('Paused')), findsOneWidget);
    expect(cardButton('Resume'), findsOneWidget);
    expect(tester.getRect(cardButton('Resume')), buttonRect);
  });

  testWidgets('at twice the text size in Spanish the button stays put', (
    tester,
  ) async {
    final engine = FakeSermonAudioEngine();
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      engine: engine,
      locale: const Locale('es'),
      textScale: 2,
    );
    final play = cardButton('Reproducir');
    final buttonRect = tester.getRect(play);

    await tester.tap(play);
    await settleTab(tester);
    engine.emitPosition(const Duration(minutes: 1));
    await settleTab(tester);
    expect(tester.getRect(cardButton('Pausar')), buttonRect);

    await tester.tap(cardButton('Pausar'));
    await settleTab(tester);
    expect(inCard(find.text('En pausa')), findsOneWidget);
    expect(tester.getRect(cardButton('Reanudar')), buttonRect);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the latest sermon, finished, plays again', (tester) async {
    final engine = FakeSermonAudioEngine();
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      engine: engine,
    );
    await tester.tap(cardButton('Play'));
    await settleTab(tester);

    engine.emitPosition(const Duration(minutes: 40));
    engine.emitState(
      const SermonAudioEngineState(
        isPlaying: false,
        isBuffering: false,
        isCompleted: true,
      ),
    );
    await settleTab(tester);

    expect(inCard(find.text('Latest sermon')), findsOneWidget);
    expect(cardButton('Play again'), findsOneWidget);
  });

  testWidgets('a latest sermon without audio offers its notes', (tester) async {
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository([tabSermons[4], tabSermons[0]]),
    );

    expect(inCard(find.text('Tab sermon 4')), findsOneWidget);
    expect(inCard(find.text('Audio not uploaded yet')), findsOneWidget);
    expect(
      tester.widget<FilledButton>(cardButton('Read notes')).onPressed,
      isNotNull,
    );
    await tester.tap(cardButton('Read notes'));
    await tester.pumpAndSettle();

    expect(find.text('Detail tab-sermon-4'), findsOneWidget);
  });

  testWidgets('the card body opens the sermon', (tester) async {
    await pumpSermonsTab(tester, repository: RecordingSermonsRepository());

    await tester.tap(inCard(find.text('Pastor 0')));
    await tester.pumpAndSettle();

    expect(find.text('Detail tab-sermon-0'), findsOneWidget);
  });

  testWidgets('the button plays through the list action', (tester) async {
    late _RecordingActions actions;
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      overrides: [
        sermonListActionsProvider.overrideWith(
          (ref) => actions = _RecordingActions(ref),
        ),
      ],
    );

    await tester.tap(cardButton('Play'));
    await tester.pump();

    expect(actions.toggled.map((sermon) => sermon.id), ['tab-sermon-0']);
  });

  testWidgets('audio that cannot load says so on the card, with a retry', (
    tester,
  ) async {
    final engine = _FailingLoadEngine()..failures = 1;
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      engine: engine,
    );

    await tester.tap(cardButton('Play'));
    await settleTab(tester);

    expect(inCard(find.text('Audio could not be loaded')), findsOneWidget);
    expect(find.byType(SnackBar), findsNothing);
    expect(engine.playCount, 0);

    await tester.tap(inCard(find.text('Retry')));
    await settleTab(tester);

    expect(inCard(find.text('Audio could not be loaded')), findsNothing);
    expect(engine.playCount, 1);
    expect(cardButton('Pause'), findsOneWidget);
  });

  testWidgets('loading shows a still icon when animations are off', (
    tester,
  ) async {
    final engine = BlockingSermonAudioEngine();
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(),
      engine: engine,
      disableAnimations: true,
    );

    await tester.tap(cardButton('Play'));
    await tester.pump();
    await tester.pump();

    expect(inCard(find.byIcon(Icons.hourglass_top_rounded)), findsOneWidget);
    expect(inCard(find.byType(CircularProgressIndicator)), findsNothing);
    expect(tester.widget<FilledButton>(cardButton('Play')).onPressed, isNull);
  });

  testWidgets('a month, a search or no sermons hide the card', (tester) async {
    await pumpSermonsTab(
      tester,
      repository: RecordingSermonsRepository(null, true),
      showDiscoveryControls: true,
    );
    expect(card, findsOneWidget);

    await tester.tap(find.byTooltip('Choose date range'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Jan'));
    await settleTab(tester);
    expect(find.text('Tab sermon 0'), findsOneWidget);
    expect(card, findsNothing);

    await tester.tap(find.byTooltip('Back to recent sermons'));
    await settleTab(tester);
    expect(card, findsOneWidget);

    await tester.tap(find.byTooltip('Search sermons'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Tab');
    await tester.pump(const Duration(milliseconds: 400));
    await settleTab(tester);
    expect(card, findsNothing);
  });

  testWidgets('no sermons, no card', (tester) async {
    await pumpSermonsTab(tester, repository: RecordingSermonsRepository([]));

    expect(card, findsNothing);
  });

  testWidgets('the card takes at most a third of a 6.3-inch screen', (
    tester,
  ) async {
    const size = Size(402, 874);
    final longTitle = Sermon(
      id: 'long',
      title:
          'Hope that does not disappoint in the middle of suffering and '
          'waiting for the redemption of our bodies',
      speaker: 'Pastor David Chen',
      date: '2026-06-28',
      series: 'Romans',
      primaryReference: 'Romans 8:18-30',
      duration: const Duration(minutes: 39, seconds: 40),
      summary: '',
      outline: const [],
      references: const [],
      audioUrl: 'https://example.com/long.mp3',
    );
    await pumpSermonsTab(
      tester,
      size: size,
      repository: RecordingSermonsRepository([longTitle, ...tabSermons]),
      progress: MemoryProgressRepository(
        recentPlayed: 'long',
        positions: {'long': const Duration(minutes: 12)},
      ),
    );

    expect(inCard(find.text('Continue listening')), findsOneWidget);
    expect(tester.getSize(card).height, lessThanOrEqualTo(size.height / 3));
    expect(tester.takeException(), isNull);
  });
}

class _RecordingActions extends SermonListActions {
  _RecordingActions(super.ref);

  final toggled = <Sermon>[];

  @override
  Future<void> togglePlayback(Sermon sermon) async {
    toggled.add(sermon);
  }
}

class _FailingLoadEngine extends FakeSermonAudioEngine {
  int failures = 0;

  @override
  Future<Duration?> setSource(Sermon sermon, {required double speed}) {
    if (failures > 0) {
      failures -= 1;
      throw StateError('no network');
    }
    return super.setSource(sermon, speed: speed);
  }
}
