import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_focus.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';

import 'sermons_tab_test_support.dart';

/// The recent sermons feature one sermon: the one in the player, the one to
/// continue, or the latest.
void main() {
  final latest = tabSermons[0];
  final older = tabSermons[2];
  final withoutAudio = tabSermons[4];

  test('no sermons, no focus', () {
    expect(
      pickSermonFocus(
        recent: const [],
        player: SermonPlayerSnapshot(sermon: older, isPlaying: true),
      ),
      isNull,
    );
  });

  test('the sermon in the player while it plays or is paused', () {
    final playing = pickSermonFocus(
      recent: tabSermons,
      player: SermonPlayerSnapshot(sermon: older, isPlaying: true),
      recentPlayed: tabSermons[1],
      recentPlayedPosition: const Duration(minutes: 10),
    )!;
    expect(playing.sermon, older);
    expect(playing.kind, SermonFocusKind.playing);

    final paused = pickSermonFocus(
      recent: tabSermons,
      player: SermonPlayerSnapshot(sermon: older, isPaused: true),
    )!;
    expect(paused.sermon, older);
    expect(paused.kind, SermonFocusKind.paused);
  });

  test('a sermon the player only loaded is not featured', () {
    final focus = pickSermonFocus(
      recent: tabSermons,
      player: SermonPlayerSnapshot(sermon: older),
    )!;
    expect(focus.sermon, latest);
    expect(focus.kind, SermonFocusKind.latest);
  });

  test('the recently played sermon while it is partway through', () {
    final focus = pickSermonFocus(
      recent: tabSermons,
      player: SermonPlayerSnapshot.idle,
      recentPlayed: older,
      recentPlayedPosition: const Duration(minutes: 15),
    )!;
    expect(focus.sermon, older);
    expect(focus.kind, SermonFocusKind.continueListening);

    // Finished or barely started: the latest instead.
    for (final position in const [
      Duration(seconds: 3),
      Duration(minutes: 39, seconds: 50),
    ]) {
      expect(
        pickSermonFocus(
          recent: tabSermons,
          player: SermonPlayerSnapshot.idle,
          recentPlayed: older,
          recentPlayedPosition: position,
        )!.kind,
        SermonFocusKind.latest,
      );
    }
  });

  test('the latest, to play again once the member finished it', () {
    final fresh = pickSermonFocus(
      recent: tabSermons,
      player: SermonPlayerSnapshot.idle,
    )!;
    expect(fresh.sermon, latest);
    expect(fresh.isFinished, isFalse);

    final finishedInPlayer = pickSermonFocus(
      recent: tabSermons,
      player: SermonPlayerSnapshot(sermon: latest, isCompleted: true),
    )!;
    expect(finishedInPlayer.kind, SermonFocusKind.latest);
    expect(finishedInPlayer.isFinished, isTrue);

    final finishedSaved = pickSermonFocus(
      recent: tabSermons,
      player: SermonPlayerSnapshot.idle,
      latestPosition: const Duration(minutes: 39, seconds: 50),
    )!;
    expect(finishedSaved.isFinished, isTrue);
  });

  test('a latest sermon without audio is featured, never as finished', () {
    final focus = pickSermonFocus(
      recent: [withoutAudio, latest],
      player: SermonPlayerSnapshot(sermon: withoutAudio, isCompleted: true),
    )!;
    expect(focus.sermon, withoutAudio);
    expect(focus.sermon.hasAudio, isFalse);
    expect(focus.isFinished, isFalse);
  });

  test('the cards under the focus card leave its sermon out', () {
    final recent = tabSermons.take(4).toList();
    final latestFocus = pickSermonFocus(
      recent: recent,
      player: SermonPlayerSnapshot.idle,
    )!;
    expect(latestFocus.othersIn(recent).map((sermon) => sermon.id), [
      'tab-sermon-1',
      'tab-sermon-2',
      'tab-sermon-3',
    ]);

    final continueFocus = pickSermonFocus(
      recent: recent,
      player: SermonPlayerSnapshot.idle,
      recentPlayed: older,
      recentPlayedPosition: const Duration(minutes: 12),
    )!;
    expect(continueFocus.kind, SermonFocusKind.continueListening);
    expect(continueFocus.othersIn(recent).map((sermon) => sermon.id), [
      'tab-sermon-0',
      'tab-sermon-1',
      'tab-sermon-3',
    ]);

    // A sermon older than the recent four leaves all four listed.
    final outside = SermonFocus(
      sermon: withoutAudio,
      kind: SermonFocusKind.continueListening,
    );
    expect(outside.othersIn(recent), recent);
  });

  test('the player status of each listed sermon', () {
    final player = SermonPlayerSnapshot(sermon: older, isPaused: true);
    expect(player.statusOf(older), SermonPlaybackStatus.paused);
    expect(player.statusOf(latest), SermonPlaybackStatus.none);
    expect(
      SermonPlayerSnapshot(sermon: older, isPlaying: true).statusOf(older),
      SermonPlaybackStatus.playing,
    );
    expect(
      SermonPlayerSnapshot(sermon: older).statusOf(older),
      SermonPlaybackStatus.none,
    );
  });

  test('only the recent list, not a month, search or filter, is recent', () {
    expect(SermonListRequest.forTab().isRecent, isTrue);
    expect(SermonListRequest.forTab().limit, 4);
    final month = SermonListRequest.forTab(
      monthFrom: DateTime.utc(2026, 6),
      monthTo: DateTime.utc(2026, 7),
    );
    expect(month.isRecent, isFalse);
    expect(month.limit, 50);
    // A search or filter ignores the month and has no date range.
    for (final request in [
      SermonListRequest.forTab(query: 'hope', monthFrom: DateTime.utc(2026)),
      SermonListRequest.forTab(speaker: 'Pastor 1'),
      SermonListRequest.forTab(series: 'Romans'),
      SermonListRequest.forTab(topic: 'Hope'),
    ]) {
      expect(request.isRecent, isFalse);
      expect(request.from, isNull);
      expect(request.to, isNull);
    }
  });
}
