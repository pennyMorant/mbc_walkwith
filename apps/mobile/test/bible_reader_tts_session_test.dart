import 'dart:async';

import 'package:audio_service/audio_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/media/app_media_session.dart';
import 'package:mbc_walkwith/features/bible/application/tts/bible_reader_tts_binding.dart';
import 'package:mbc_walkwith/features/bible/application/tts/bible_reader_tts_session.dart';
import 'package:mbc_walkwith/features/bible/data/bible_tts_controller.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_reading_source.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_tts_state.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';

import 'bible_translation_fixtures.dart';

void main() {
  test(
    'session converts expected playback failures into visible state',
    () async {
      final engine = _SessionTtsEngine()..failSpeak = true;
      final session = _session(engine: engine);

      await session.play(
        verses: _verses,
        translation: testWebTranslation,
        source: BibleReadingSource.personal,
        bookId: 'john',
        bookName: 'John',
        chapter: 1,
        firstVisibleVerseIndex: 0,
      );

      expect(session.state.status, BibleTtsStatus.error);
      expect(session.state.errorCode, BibleTtsErrorCode.ttsStartFailed);
      session.dispose();
    },
  );

  test('interrupted playback retries from the current verse', () async {
    var firstVisibleIndex = 1;
    final engine = _SessionTtsEngine()..speakResults.addAll([0, 1]);
    final session = _session(engine: engine);

    await session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: firstVisibleIndex,
    );
    expect(session.state.status, BibleTtsStatus.interrupted);
    expect(session.state.currentVerseIndex, 1);

    firstVisibleIndex = 0;
    await session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: firstVisibleIndex,
    );

    expect(engine.spokenTexts, ['2. With God', '2. With God']);
    expect(session.state.status, BibleTtsStatus.stopped);
    session.dispose();
  });

  test('a different passage starts from its own visible verse', () async {
    final engine = _SessionTtsEngine()..speakResults.addAll([0, 1, 1]);
    final session = _session(engine: engine);

    await session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 1,
    );
    await session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'rom',
      bookName: 'Romans',
      chapter: 8,
      firstVisibleVerseIndex: 0,
    );

    expect(engine.spokenTexts, [
      '2. With God',
      '1. In the beginning',
      '2. With God',
    ]);
    expect(
      session.isActivePassage(
        translationId: testWebTranslation.id,
        bookId: 'rom',
        chapter: 8,
        source: BibleReadingSource.personal,
      ),
      isTrue,
    );
    // The same chapter opened as a plan day is not this reading.
    expect(
      session.isActivePassage(
        translationId: testWebTranslation.id,
        bookId: 'rom',
        chapter: 8,
        source: BibleReadingSource.readingPlan,
      ),
      isFalse,
    );
    session.dispose();
  });

  test('a reader of the chapter for another reason does not take over its '
      'reading aloud', () async {
    final engine = _SessionTtsEngine()..blockSpeak = true;
    final session = _session(engine: engine);

    // The member reads John 1 aloud for themselves, now at verse 2.
    final personal = session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 1,
    );
    await pumpEventQueue();
    expect(engine.spokenTexts, ['2. With God']);

    // A plan day of John 1 shows nothing read there and moves nothing.
    final plan = session.stateFor(
      translationId: testWebTranslation.id,
      bookId: 'john',
      chapter: 1,
      source: BibleReadingSource.readingPlan,
    );
    expect(plan.status, BibleTtsStatus.idle);
    expect(plan.currentVerseId, isNull);
    expect(plan.rate, session.state.rate);
    expect(
      session.currentVerseNumber(
        verses: _verses,
        translationId: testWebTranslation.id,
        bookId: 'john',
        chapter: 1,
        source: BibleReadingSource.readingPlan,
      ),
      isNull,
    );
    expect(
      session.currentVerseNumber(
        verses: _verses,
        translationId: testWebTranslation.id,
        bookId: 'john',
        chapter: 1,
        source: BibleReadingSource.personal,
      ),
      2,
    );
    final move = session.moveBy(
      delta: -1,
      verses: _verses,
      translation: testWebTranslation,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      source: BibleReadingSource.readingPlan,
    );
    await pumpEventQueue();
    expect(engine.spokenTexts, ['2. With God']);
    expect(
      session.isActivePassage(
        translationId: testWebTranslation.id,
        bookId: 'john',
        chapter: 1,
        source: BibleReadingSource.personal,
      ),
      isTrue,
    );

    // Its play starts the plan day from its own visible verse.
    final planPlayback = session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.readingPlan,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 0,
    );
    await pumpEventQueue();
    expect(engine.spokenTexts, ['2. With God', '1. In the beginning']);
    expect(
      session.isActivePassage(
        translationId: testWebTranslation.id,
        bookId: 'john',
        chapter: 1,
        source: BibleReadingSource.readingPlan,
      ),
      isTrue,
    );

    await session.stop();
    await Future.wait([personal, move, planPlayback]);
    session.dispose();
  });

  test('a reader of the chapter in another translation does not bind to '
      'its reading aloud', () async {
    final engine = _SessionTtsEngine()..blockSpeak = true;
    final session = _session(engine: engine);
    const shown = testCuvsTranslation;

    // The member reads John 1 aloud in WEB, now at verse 2.
    final reading = session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 1,
    );
    await pumpEventQueue();
    expect(engine.spokenTexts, ['2. With God']);

    // The App language changed: the reader shows John 1 in another pack,
    // with the same verse ids, which is not what is read aloud.
    expect(
      session.isActivePassage(
        translationId: shown.id,
        bookId: 'john',
        chapter: 1,
        source: BibleReadingSource.personal,
      ),
      isFalse,
    );
    final state = session.stateFor(
      translationId: shown.id,
      bookId: 'john',
      chapter: 1,
      source: BibleReadingSource.personal,
    );
    expect(state.status, BibleTtsStatus.idle);
    expect(state.currentVerseId, isNull);
    expect(
      session.currentVerseNumber(
        verses: _verses,
        translationId: shown.id,
        bookId: 'john',
        chapter: 1,
        source: BibleReadingSource.personal,
      ),
      isNull,
    );
    final move = session.moveBy(
      delta: 1,
      verses: _verses,
      translation: shown,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      source: BibleReadingSource.personal,
    );
    await pumpEventQueue();
    expect(engine.spokenTexts, ['2. With God']);

    // Its play reads its own translation from its visible verse.
    final shownPlayback = session.play(
      verses: _verses,
      translation: shown,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 0,
    );
    await pumpEventQueue();
    expect(engine.spokenTexts, ['2. With God', '1. In the beginning']);
    expect(
      session.isActivePassage(
        translationId: shown.id,
        bookId: 'john',
        chapter: 1,
        source: BibleReadingSource.personal,
      ),
      isTrue,
    );

    await session.stop();
    await Future.wait([reading, move, shownPlayback]);
    session.dispose();
  });

  test(
    'native media session publishes verse metadata and pauses TTS',
    () async {
      final engine = _SessionTtsEngine()..blockSpeak = true;
      final mediaSession = AppMediaSession();
      final session = _session(engine: engine, mediaSession: mediaSession);

      final playback = session.play(
        verses: _verses,
        translation: testWebTranslation,
        source: BibleReadingSource.personal,
        bookId: 'john',
        bookName: 'John',
        chapter: 1,
        firstVisibleVerseIndex: 0,
      );
      await engine.waitForSpeakStart();

      expect(mediaSession.activeOwner, AppMediaOwner.bibleTts);
      expect(mediaSession.mediaItem.value?.title, 'John 1:1');
      expect(mediaSession.playbackState.value.playing, isTrue);

      await mediaSession.pause();
      expect(engine.pauseCount, 1);
      expect(session.state.status, BibleTtsStatus.paused);
      expect(mediaSession.playbackState.value.playing, isFalse);

      engine.completeSpeak(0);
      await playback;
      session.dispose();
    },
  );

  test('previous and next step over a verse without text', () async {
    final engine = _SessionTtsEngine()..blockSpeak = true;
    final mediaSession = AppMediaSession();
    final session = _session(engine: engine, mediaSession: mediaSession);

    // The first verse in view is the one the translation leaves out.
    final readings = [
      session.play(
        verses: _versesWithGap,
        translation: testWebTranslation,
        source: BibleReadingSource.personal,
        bookId: 'act',
        bookName: 'Acts',
        chapter: 8,
        firstVisibleVerseIndex: 1,
      ),
    ];
    await pumpEventQueue();
    expect(engine.spokenTexts, ['38. He commanded']);
    expect(mediaSession.mediaItem.value?.title, 'Acts 8:38');

    readings.add(mediaSession.skipToPrevious());
    await pumpEventQueue();
    expect(engine.spokenTexts.last, '36. Here is water');
    expect(session.state.currentVerseIndex, 0);

    readings.add(mediaSession.skipToNext());
    await pumpEventQueue();
    expect(engine.spokenTexts.last, '38. He commanded');
    expect(session.state.currentVerseIndex, 2);

    await session.stop();
    await Future.wait(readings);
    session.dispose();
  });

  group('while a playing sermon is being stopped', () {
    late _SessionTtsEngine engine;
    late AppMediaSession mediaSession;
    late _SlowSermon sermon;
    late BibleReaderTtsSession session;

    setUp(() async {
      engine = _SessionTtsEngine();
      mediaSession = AppMediaSession();
      sermon = _SlowSermon();
      session = _session(engine: engine, mediaSession: mediaSession);
      addTearDown(session.dispose);
      await mediaSession.activate(
        owner: AppMediaOwner.sermon,
        delegate: sermon,
        profile: AppMediaControlProfile.sermon,
        item: const MediaItem(id: 'sermon', title: 'Sermon'),
      );
    });

    Future<void> read(String bookId) => session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: bookId,
      bookName: bookId,
      chapter: 1,
      firstVisibleVerseIndex: 0,
    );

    test('stopping cancels the reading that has not begun', () async {
      final reading = read('john');
      await pumpEventQueue();
      await session.stop();
      sermon.stopped.complete();
      await reading;

      expect(engine.spokenTexts, isEmpty);
      expect(session.state.status, BibleTtsStatus.stopped);
      expect(mediaSession.activeOwner, isNull);
    });

    test('only the latest reading begins', () async {
      final first = read('john');
      await pumpEventQueue();
      final second = read('rom');
      sermon.stopped.complete();
      await Future.wait([first, second]);

      expect(engine.spokenTexts, ['1. In the beginning', '2. With God']);
    });
  });

  test('notification stop can be followed by a new reader playback', () async {
    final firstEngine = _SessionTtsEngine()..blockSpeak = true;
    final secondEngine = _SessionTtsEngine();
    final engines = [firstEngine, secondEngine];
    var engineIndex = 0;
    final mediaSession = AppMediaSession();
    final session = BibleReaderTtsSession(
      saveRate: (_) async {},
      recordVerseProgress: ({
        required bookId,
        required chapter,
        required verse,
        required source,
      }) async {},
      engineFactory: () => engines[engineIndex++],
      mediaSession: mediaSession,
    );

    final firstPlayback = session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 0,
    );
    await firstEngine.waitForSpeakStart();
    await mediaSession.stop();
    await firstPlayback;

    expect(session.state.status, BibleTtsStatus.stopped);
    expect(mediaSession.activeOwner, isNull);

    await session.play(
      verses: _verses,
      translation: testWebTranslation,
      source: BibleReadingSource.personal,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 0,
    );

    expect(engineIndex, 2);
    expect(secondEngine.spokenTexts, ['1. In the beginning', '2. With God']);
    expect(session.state.status, BibleTtsStatus.stopped);
    session.dispose();
  });
}

BibleReaderTtsSession _session({
  required _SessionTtsEngine engine,
  AppMediaSession? mediaSession,
}) {
  return BibleReaderTtsSession(
    saveRate: (_) async {},
    recordVerseProgress: ({
      required bookId,
      required chapter,
      required verse,
      required source,
    }) async {},
    engineFactory: () => engine,
    mediaSession: mediaSession,
  );
}

const _verses = [
  BibleVerse(id: 'john.1.1', number: 1, text: 'In the beginning'),
  BibleVerse(id: 'john.1.2', number: 2, text: 'With God'),
];

const _versesWithGap = [
  BibleVerse(id: 'act.8.36', number: 36, text: 'Here is water'),
  BibleVerse(id: 'act.8.37', number: 37, text: ''),
  BibleVerse(id: 'act.8.38', number: 38, text: 'He commanded'),
];

/// A sermon that takes a while to stop, as the platform player does.
class _SlowSermon implements AppMediaSessionDelegate {
  final stopped = Completer<void>();

  @override
  Future<void> stop() => stopped.future;

  @override
  Future<void> play() async {}

  @override
  Future<void> pause() async {}

  @override
  Future<void> skipToPrevious() async {}

  @override
  Future<void> skipToNext() async {}

  @override
  Future<void> rewind() async {}

  @override
  Future<void> fastForward() async {}

  @override
  Future<void> seek(Duration position) async {}
}

class _SessionTtsEngine implements TtsPlaybackEngine {
  final spokenTexts = <String>[];
  final speakResults = <Object?>[];
  bool failSpeak = false;
  bool blockSpeak = false;
  int pauseCount = 0;
  Completer<void>? _speakStarted;
  Completer<Object?>? _speakCompletion;

  @override
  Future<void> prepareForBackgroundPlayback() async {}

  @override
  Future<void> awaitSpeakCompletion(bool enabled) async {}

  @override
  Future<void> pause() async {
    pauseCount += 1;
  }

  @override
  Future<Object?> setLanguage(String languageCode) async => 1;

  @override
  Future<void> setPitch(double pitch) async {}

  @override
  Future<void> setSpeechRate(double rate) async {}

  @override
  Future<void> setVolume(double volume) async {}

  @override
  Future<Object?> speak(String text) async {
    spokenTexts.add(text);
    _speakStarted?.complete();
    if (failSpeak) {
      throw StateError('TTS failed');
    }
    if (blockSpeak) {
      return (_speakCompletion ??= Completer<Object?>()).future;
    }
    return speakResults.isEmpty ? 1 : speakResults.removeAt(0);
  }

  @override
  Future<void> stop() async {
    final completion = _speakCompletion;
    if (completion != null && !completion.isCompleted) {
      completion.complete(0);
      _speakCompletion = null;
    }
  }

  Future<void> waitForSpeakStart() async {
    if (spokenTexts.isNotEmpty) {
      return;
    }
    _speakStarted ??= Completer<void>();
    await _speakStarted!.future;
  }

  void completeSpeak(Object? result) {
    _speakCompletion?.complete(result);
    _speakCompletion = null;
  }
}
