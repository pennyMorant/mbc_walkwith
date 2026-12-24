import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'sermon_player_test_support.dart';
import 'test_database.dart';

void main() {
  test('signing out mid-playback keeps the position with the member', () async {
    final harness = await _Harness.start(FakeSermonAudioEngine());
    final player = await harness.playAsMember();

    await harness.signOut();
    await waitFor(() => !player.isPlaying && player.loadedUrl == null);
    await harness.repository.idle();

    expect(await harness.savedFor('member:member-1'), _memberPosition);
    expect(await harness.savedFor('guest'), _guestPosition);
    expect(player.position, Duration.zero);
  });

  test('the position just_audio reports for the releasing pause is saved for '
      'no one', () async {
    final harness = await _Harness.start(_PositionOnPauseEngine());
    final player = await harness.playAsMember();

    await harness.signOut();
    await waitFor(() => !player.isPlaying && player.loadedUrl == null);
    // Past the 1 s debounce of a position save.
    await Future<void>.delayed(const Duration(milliseconds: 1300));
    await harness.repository.idle();

    expect(await harness.savedFor('guest'), _guestPosition);
    expect(await harness.savedFor('member:member-1'), _memberPosition);
    expect(player.position, Duration.zero);
  });

  test('disposing the player after a release saves and reports nothing for '
      'the next account', () async {
    final harness = await _Harness.start(FakeSermonAudioEngine());
    final player = await harness.playAsMember();
    await harness.signOut();
    await waitFor(() => player.loadedUrl == null);
    await harness.repository.idle();
    final reportsBefore = harness.repository.reports.length;

    harness.container.dispose();
    await harness.repository.idle();

    expect(await harness.savedFor('guest'), _guestPosition);
    expect(harness.repository.reports, hasLength(reportsBefore));
  });

  test('server progress that arrives after an account change is written for '
      'no one', () async {
    final harness = await _Harness.start(
      FakeSermonAudioEngine(),
      repositoryFetch: Completer<SermonRemoteProgress?>(),
    );
    final player = harness.container.read(sermonPlayerSessionProvider);
    await harness.container.read(localAccountKeyProvider.future);
    // The member opens the sermon; the server progress request starts.
    await player.update(sermon: playerTestSermon);
    await waitFor(() => player.loadedUrl != null);

    await harness.signOut();
    await waitFor(() => player.loadedUrl == null);
    harness.repository.fetch!.complete(
      SermonRemoteProgress(
        sermonId: playerTestSermon.id,
        position: const Duration(minutes: 12),
        completed: false,
        updatedAt: DateTime.now().toUtc(),
      ),
    );
    await flushAsync();
    await harness.repository.idle();

    expect(harness.repository.fetchedFor, ['member:member-1']);
    expect(await harness.savedFor('guest'), _guestPosition);
    expect(await harness.savedFor('member:member-1'), Duration.zero);
    expect(player.position, Duration.zero);
  });
}

const _guestPosition = Duration(minutes: 2);
const _memberPosition = Duration(minutes: 5);

/// A member listening on a device whose guest has their own place in the
/// same sermon.
class _Harness {
  _Harness._(this.container, this.repository, this.engine, this._account);

  final ProviderContainer container;
  final _AccountRepository repository;
  final FakeSermonAudioEngine engine;
  final _MutableAccount _account;

  static Future<_Harness> start(
    FakeSermonAudioEngine engine, {
    Completer<SermonRemoteProgress?>? repositoryFetch,
  }) async {
    final account = _MutableAccount();
    SharedPreferences.setMockInitialValues({});
    final database = AppDatabase(openTestDatabaseConnection());
    final repository = _AccountRepository(
      await SharedPreferences.getInstance(),
      database,
      accountKey: () async => account.key,
      fetch: repositoryFetch,
    );
    final container = ProviderContainer(
      overrides: [
        memberSessionOverrideWith(() => account.session),
        sermonProgressRepositoryProvider.overrideWithValue(repository),
        sermonAudioEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    addTearDown(() async {
      container.dispose();
      await closeWhenIdle(repository, database);
    });
    await repository.savePosition(
      sermonId: playerTestSermon.id,
      position: _guestPosition,
      forAccount: 'guest',
    );
    return _Harness._(container, repository, engine, account);
  }

  Future<SermonPlayerSession> playAsMember() async {
    final player = container.read(sermonPlayerSessionProvider);
    await container.read(localAccountKeyProvider.future);
    await player.update(sermon: playerTestSermon);
    await player.togglePlayback();
    await flushAsync();
    engine.emitPosition(_memberPosition);
    await flushAsync();
    return player;
  }

  Future<void> signOut() async {
    _account
      ..key = 'guest'
      ..session = null;
    container.invalidate(memberSessionProvider);
    await waitFor(
      () => container.read(localAccountKeyProvider).value == 'guest',
    );
  }

  Future<Duration> savedFor(String accountKey) async {
    final progress = await repository.savedLocalProgress(
      playerTestSermon.id,
      forAccount: accountKey,
    );
    return progress.position;
  }
}

class _MutableAccount {
  String key = 'member:member-1';
  MemberSession? session = _member;
}

/// Records which account each server progress request was made for, and
/// holds the reply when [fetch] is given.
class _AccountRepository extends RecordingSermonProgressRepository {
  _AccountRepository(
    super.preferences,
    super.database, {
    super.accountKey,
    this.fetch,
  });

  final Completer<SermonRemoteProgress?>? fetch;
  final fetchedFor = <String>[];

  @override
  Future<SermonRemoteProgress?> fetchRemoteProgress(
    String sermonId, {
    required String forAccount,
  }) {
    fetchedFor.add(forAccount);
    return fetch?.future ??
        super.fetchRemoteProgress(sermonId, forAccount: forAccount);
  }
}

/// just_audio's position stream emits the current position on every player
/// event, a pause included.
class _PositionOnPauseEngine extends FakeSermonAudioEngine {
  Duration _current = Duration.zero;

  @override
  void emitPosition(Duration position) {
    _current = position;
    super.emitPosition(position);
  }

  @override
  Future<void> pause() async {
    await super.pause();
    super.emitPosition(_current + const Duration(milliseconds: 150));
  }
}

const _member = MemberSession(
  accessToken: 'token-1',
  member: MemberProfile(
    id: 'member-1',
    email: 'one@example.com',
    displayName: 'One',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
