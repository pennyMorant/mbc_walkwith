import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/bible/application/tts/bible_reader_tts_session.dart';
import 'package:mbc_walkwith/features/bible/application/tts/bible_reader_tts_session_provider.dart';
import 'package:mbc_walkwith/features/bible/data/bible_tts_controller.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_reading_source.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_tts_state.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'bible_translation_fixtures.dart';
import 'member_session_test_support.dart';

/// Bible TTS records each verse it starts as reading progress, in the
/// background while the next verse is read.
void main() {
  test('a failed session restore records no verse and leaves nothing '
      'uncaught', () async {
    final harness = await _Harness.create([
      memberSessionOverrideWith(
        () => throw const StoredSessionUnreadable('locked'),
      ),
    ]);

    harness.container.listen(localAccountKeyProvider, (_, _) {});
    await _settle();
    expect(harness.container.read(localAccountKeyProvider).hasError, isTrue);

    final uncaught = await harness.collectUncaught(() async {
      await harness.play(_verses);
      await _settle();
    });

    expect(uncaught, isEmpty);
    expect(harness.engine.spoken, hasLength(3));
    expect(harness.repository.saved, isEmpty);
    // The session owner reports the failed restore; reading aloud adds none.
    expect(harness.reporter.recentReports, isEmpty);
  });

  test('a progress write that fails is reported once per verse and reading '
      'goes on', () async {
    final harness = await _Harness.create([memberSessionOverride(null)]);
    harness.repository.failure = () => StateError('database is closed');
    await harness.container.read(localAccountKeyProvider.future);

    final uncaught = await harness.collectUncaught(() async {
      await harness.play(_verses);
      await _settle();
    });

    expect(uncaught, isEmpty);
    expect(harness.engine.spoken, hasLength(3));
    expect(
      harness.reporter.recentReports.map((report) => report.context),
      List.filled(3, 'saving reading progress'),
    );
  });

  test('reading a plan day aloud does not move continue reading', () async {
    final harness = await _Harness.create([memberSessionOverride(null)]);
    await harness.container.read(localAccountKeyProvider.future);

    await harness.play(_verses, source: BibleReadingSource.readingPlan);
    await _settle();

    expect(harness.engine.spoken, hasLength(3));
    expect(harness.repository.saved, isEmpty);

    // The same passage read as the member's own reading is recorded.
    await harness.play(_verses);
    await _settle();
    expect(harness.repository.saved, [
      'guest john.1.1',
      'guest john.1.2',
      'guest john.1.3',
    ]);
  });

  test('another account signing in stops reading aloud and records nothing '
      'for it', () async {
    final key = _AccountKey('member:m1');
    final harness = await _Harness.create([
      localAccountKeyProvider.overrideWith((ref) => key.next.future),
    ]);
    await harness.container.read(localAccountKeyProvider.future);
    harness.engine.holdSpeech = true;

    unawaited(harness.play(_verses));
    await _settle();
    // The member signs out while verse 1 is read; the guest is still loading
    // when verse 2 starts.
    key.reload(harness.container);
    await _settle();
    harness.engine.finishVerse();
    await _settle();
    key.settle('guest');
    await _settle();
    harness.engine.finishVerse();
    await _settle();

    expect(harness.session.state.status, BibleTtsStatus.stopped);
    expect(harness.engine.spoken, hasLength(2));
    expect(harness.repository.saved, ['member:m1 john.1.1']);
  });
}

const _verses = [
  BibleVerse(id: 'john.1.1', number: 1, text: 'In the beginning'),
  BibleVerse(id: 'john.1.2', number: 2, text: 'With God'),
  BibleVerse(id: 'john.1.3', number: 3, text: 'All things'),
];

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// The account key, reloaded the way a sign-in or sign-out reloads it.
class _AccountKey {
  _AccountKey(String first) {
    next.complete(first);
  }

  Completer<String> next = Completer<String>();

  void reload(ProviderContainer container) {
    next = Completer<String>();
    container.invalidate(localAccountKeyProvider);
  }

  void settle(String accountKey) => next.complete(accountKey);
}

class _Harness {
  _Harness._(this.container, this.repository, this.engine, this.reporter);

  final ProviderContainer container;
  final _RecordingStudyRepository repository;
  final _HeldTtsEngine engine;
  final LocalAppErrorReporter reporter;

  BibleReaderTtsSession get session =>
      container.read(bibleReaderTtsSessionProvider);

  static Future<_Harness> create(List<Override> overrides) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final repository = _RecordingStudyRepository();
    final engine = _HeldTtsEngine();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      retry: (_, _) => null,
      overrides: [
        ...overrides,
        sharedPreferencesProvider.overrideWithValue(preferences),
        appErrorReporterProvider.overrideWithValue(reporter),
        studyRepositoryProvider.overrideWithValue(repository),
        bibleTtsEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    return _Harness._(container, repository, engine, reporter);
  }

  Future<void> play(
    List<BibleVerse> verses, {
    BibleReadingSource source = BibleReadingSource.personal,
  }) {
    return session.play(
      verses: verses,
      translation: testWebTranslation,
      source: source,
      bookId: 'john',
      bookName: 'John',
      chapter: 1,
      firstVisibleVerseIndex: 0,
    );
  }

  Future<List<Object>> collectUncaught(Future<void> Function() body) async {
    final uncaught = <Object>[];
    await runZonedGuarded(body, (error, _) => uncaught.add(error));
    return uncaught;
  }
}

class _RecordingStudyRepository implements StudyRepository {
  final saved = <String>[];

  /// Each failing write throws a new error, as storage does: one error
  /// object is reported once.
  Object Function()? failure;

  @override
  Future<void> saveReadingProgress({
    required String accountKey,
    required String bookId,
    required int chapter,
    String? verseId,
  }) async {
    final error = failure;
    if (error != null) {
      throw error();
    }
    saved.add('$accountKey $verseId');
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Reads each verse at once, or holds it until [finishVerse] while
/// [holdSpeech] is set.
class _HeldTtsEngine implements TtsPlaybackEngine {
  final spoken = <String>[];
  bool holdSpeech = false;
  Completer<Object?>? _speech;

  void finishVerse() {
    _speech?.complete(1);
    _speech = null;
  }

  @override
  Future<Object?> speak(String text) {
    spoken.add(text);
    if (!holdSpeech) {
      return Future.value(1);
    }
    return (_speech = Completer<Object?>()).future;
  }

  @override
  Future<void> stop() async {
    _speech?.complete(0);
    _speech = null;
  }

  @override
  Future<void> prepareForBackgroundPlayback() async {}

  @override
  Future<void> awaitSpeakCompletion(bool enabled) async {}

  @override
  Future<void> pause() async {}

  @override
  Future<Object?> setLanguage(String languageCode) async => 1;

  @override
  Future<void> setPitch(double pitch) async {}

  @override
  Future<void> setSpeechRate(double rate) async {}

  @override
  Future<void> setVolume(double volume) async {}
}
