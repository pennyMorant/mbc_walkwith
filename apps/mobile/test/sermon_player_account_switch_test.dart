import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/member_auth/data/local_account_key.dart';
import 'package:mbc_walkwith/features/member_auth/data/member_session_repository.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';

import 'member_session_test_support.dart';
import 'sermon_player_test_support.dart';

void main() {
  test('signing out mid-playback keeps the position with the member', () async {
    var account = 'member:member-1';
    MemberSession? session = _member;
    final (repository, database) = await createPlayerTestRepository(
      accountKey: () async => account,
    );
    final engine = FakeSermonAudioEngine();
    final container = ProviderContainer(
      overrides: [
        memberSessionOverrideWith(() => session),
        sermonProgressRepositoryProvider.overrideWithValue(repository),
        sermonAudioEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    addTearDown(() async {
      container.dispose();
      await closeWhenIdle(repository, database);
    });
    // The guest on this device has their own place in the same sermon.
    account = 'guest';
    await repository.savePosition(
      sermonId: playerTestSermon.id,
      position: const Duration(minutes: 2),
    );
    account = 'member:member-1';
    final player = container.read(sermonPlayerSessionProvider);
    await container.read(localAccountKeyProvider.future);
    await player.update(sermon: playerTestSermon);
    await player.togglePlayback();
    await flushAsync();
    engine.emitPosition(const Duration(minutes: 5));
    await flushAsync();

    // The member signs out while the sermon is still playing.
    account = 'guest';
    session = null;
    container.invalidate(memberSessionProvider);
    await waitFor(
      () => container.read(localAccountKeyProvider).value == 'guest',
    );
    await waitFor(() => !player.isPlaying && player.loadedUrl == null);
    await repository.idle();

    account = 'member:member-1';
    expect(
      await repository.savedPosition(playerTestSermon.id),
      const Duration(minutes: 5),
    );
    account = 'guest';
    expect(
      await repository.savedPosition(playerTestSermon.id),
      const Duration(minutes: 2),
    );
    expect(player.position, Duration.zero);
  });
}

const _member = MemberSession(
  accessToken: 'token-1',
  member: MemberProfile(
    id: 'member-1',
    email: 'one@example.com',
    displayName: 'One',
    roles: ['member'],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
