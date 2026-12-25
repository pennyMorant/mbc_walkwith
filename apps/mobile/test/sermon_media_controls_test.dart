import 'package:audio_service/audio_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/media/app_media_session.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session.dart';

import 'sermon_player_test_support.dart';

/// Lock-screen, notification and headset commands reach the sermon player
/// session, never the audio engine, so they keep what the session owns.
void main() {
  late _Harness harness;

  setUp(() async {
    harness = await _Harness.start();
  });

  tearDown(() => harness.close());

  test('after an account change the lock screen no longer shows the sermon '
      'and its play button resumes nothing', () async {
    await harness.playAsMember();
    expect(harness.media.activeOwner, AppMediaOwner.sermon);
    expect(harness.media.mediaItem.value?.id, 'sermon:${playerTestSermon.id}');

    harness.account = 'guest';
    await harness.session.releaseForAccountChange();
    await flushAsync();

    expect(harness.media.activeOwner, isNull);
    expect(harness.media.mediaItem.value, isNull);

    final playsBefore = harness.engine.playCount;
    await harness.media.play();
    await flushAsync();

    expect(harness.engine.playCount, playsBefore);
    expect(harness.session.isPlaying, isFalse);
  });

  test('lock-screen pause and play go through the session', () async {
    await harness.playAsMember();
    harness.engine.emitPosition(const Duration(minutes: 3));
    await flushAsync();

    await harness.media.pause();
    await harness.repository.idle();

    expect(harness.session.isPlaying, isFalse);
    expect(
      harness.repository.reports.last.position,
      const Duration(minutes: 3),
    );
    expect(harness.media.playbackState.value.playing, isFalse);

    await harness.media.play();
    await flushAsync();

    expect(harness.session.isPlaying, isTrue);
    expect(harness.media.playbackState.value.playing, isTrue);
  });

  test(
    'lock-screen play restarts a completed sermon from the beginning',
    () async {
      await harness.playAsMember();
      harness.engine.emitCompleted();
      await flushAsync();
      expect(harness.session.isCompleted, isTrue);

      await harness.media.play();
      await flushAsync();

      expect(harness.engine.seekCalls.last, Duration.zero);
      expect(harness.session.isPlaying, isTrue);
    },
  );

  test('opening another sermon stops the playing one, plays nothing and '
      'leaves the lock screen', () async {
    await harness.playAsMember();
    harness.engine.emitPosition(const Duration(minutes: 6));
    await flushAsync();

    await harness.session.update(sermon: playerTestSecondSermon);
    await harness.repository.idle();

    expect(harness.engine.isPlaying, isFalse);
    expect(harness.session.isPlaying, isFalse);
    expect(harness.session.loadedUrl, playerTestSecondSermon.audioUrl);
    expect(harness.media.activeOwner, isNull);
    final saved = harness.repository.reports.single;
    expect(saved.sermonId, playerTestSermon.id);
    expect(saved.position, const Duration(minutes: 6));
    expect(
      harness.repository.recentPlayedSermonId(harness.account),
      playerTestSermon.id,
    );

    await harness.session.togglePlayback();
    await flushAsync();

    expect(harness.engine.isPlaying, isTrue);
    expect(harness.session.isPlaying, isTrue);
    expect(
      harness.media.mediaItem.value?.id,
      'sermon:${playerTestSecondSermon.id}',
    );
  });

  test('opening another sermon after one finished plays nothing', () async {
    await harness.playAsMember();
    harness.engine.emitCompleted();
    await flushAsync();

    await harness.session.update(sermon: playerTestSecondSermon);
    await harness.repository.idle();

    expect(harness.engine.isPlaying, isFalse);
    expect(harness.session.isPlaying, isFalse);
    // The finished sermon was reported once, at its end.
    expect(harness.repository.reports.single.completed, isTrue);
  });

  test('a sermon opened while another starts does not play', () async {
    await harness.session.update(sermon: playerTestSermon);

    final starting = harness.session.togglePlayback();
    await harness.session.update(sermon: playerTestSecondSermon);
    await starting;
    await flushAsync();

    expect(harness.engine.isPlaying, isFalse);
    expect(harness.session.isPlaying, isFalse);
    expect(harness.media.activeOwner, isNull);
  });

  test('the lock-screen scrubber and skip buttons are user seeks the session '
      'saves', () async {
    await harness.playAsMember();

    await harness.media.seek(const Duration(minutes: 12));
    await harness.repository.idle();
    expect(harness.session.position, const Duration(minutes: 12));
    expect(
      harness.repository.reports.last.position,
      const Duration(minutes: 12),
    );

    await harness.media.rewind();
    expect(harness.session.position, const Duration(minutes: 11, seconds: 45));
    await harness.media.fastForward();
    await harness.media.skipToNext();
    expect(harness.session.position, const Duration(minutes: 12, seconds: 15));

    // Past the end stays at the end.
    await harness.media.seek(const Duration(hours: 2));
    expect(harness.session.position, playerTestSermon.duration);
  });

  test('stop from the system controls pauses, saves and leaves them', () async {
    await harness.playAsMember();
    harness.engine.emitPosition(const Duration(minutes: 4));
    await flushAsync();

    await harness.media.stop();
    await harness.repository.idle();

    expect(harness.session.isPlaying, isFalse);
    expect(
      harness.repository.reports.last.position,
      const Duration(minutes: 4),
    );
    expect(harness.media.activeOwner, isNull);
    expect(harness.media.mediaItem.value, isNull);
  });

  test('Bible reading aloud taking the controls pauses the sermon', () async {
    await harness.playAsMember();

    await harness.media.activate(
      owner: AppMediaOwner.bibleTts,
      delegate: _NoopDelegate(),
      profile: AppMediaControlProfile.bibleTts,
      item: const MediaItem(id: 'bible:web:jhn:3', title: 'John 3'),
    );
    await flushAsync();

    expect(harness.session.isPlaying, isFalse);
    expect(harness.media.activeOwner, AppMediaOwner.bibleTts);
  });
}

class _Harness {
  _Harness._(this.repository, this._database, this.media, this.engine);

  static Future<_Harness> start() async {
    late final _Harness harness;
    final (repository, database) = await createPlayerTestRepository(
      accountKey: () async => harness.account,
    );
    harness = _Harness._(
      repository,
      database,
      AppMediaSession(),
      FakeSermonAudioEngine(),
    );
    harness.session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => harness.engine,
      mediaSession: harness.media,
    );
    return harness;
  }

  final RecordingSermonProgressRepository repository;
  final AppDatabase _database;
  final AppMediaSession media;
  final FakeSermonAudioEngine engine;
  late final SermonPlayerSession session;
  String account = 'member:synthetic-a';

  Future<void> playAsMember() async {
    await session.update(sermon: playerTestSermon);
    await waitFor(() => session.loadedUrl != null);
    await session.togglePlayback();
    await flushAsync();
    expect(session.isPlaying, isTrue);
  }

  Future<void> close() async {
    session.dispose();
    await closeWhenIdle(repository, _database);
  }
}

class _NoopDelegate implements AppMediaSessionDelegate {
  @override
  Future<void> play() async {}
  @override
  Future<void> pause() async {}
  @override
  Future<void> stop() async {}
  @override
  Future<void> seek(Duration position) async {}
  @override
  Future<void> rewind() async {}
  @override
  Future<void> fastForward() async {}
  @override
  Future<void> skipToPrevious() async {}
  @override
  Future<void> skipToNext() async {}
}
