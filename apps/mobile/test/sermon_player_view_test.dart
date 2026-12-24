import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_player_view.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

import 'sermon_player_test_support.dart';

/// The detail page's player collapses to one line only when the sermon has
/// no audio; a failed, loading or offline sermon keeps the whole player.
void main() {
  Future<void> pumpView(
    WidgetTester tester, {
    Sermon sermon = playerTestSermon,
    String? loadedUrl,
    String? loadError,
    bool isLoadingSource = false,
    SermonAudioDownloadState downloadState =
        const SermonAudioDownloadState.notDownloaded(),
    VoidCallback? onRetryLoad,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(
          body: SermonPlayerView(
            sermon: sermon,
            speed: 1,
            position: Duration.zero,
            duration: sermon.duration,
            loadedUrl: loadedUrl,
            loadError: loadError,
            isPlaying: false,
            isBuffering: false,
            isLoadingSource: isLoadingSource,
            downloadState: downloadState,
            onSeekToProgress: (_) {},
            onRetryLoad: onRetryLoad ?? () {},
            onRewind: () {},
            onForward: () {},
            onTogglePlayback: () {},
            onSpeedPressed: () {},
            onDownloadPressed: () {},
            onSleepTimerPressed: () {},
          ),
        ),
      ),
    );
  }

  void expectFullPlayer() {
    expect(find.byType(Slider), findsOneWidget);
    expect(find.byTooltip('Play'), findsOneWidget);
    expect(find.text('1x'), findsOneWidget);
    expect(
      find.text('Audio not uploaded yet. The notes and Scripture are below.'),
      findsNothing,
    );
  }

  testWidgets('no audio: one line, no disabled controls', (tester) async {
    await pumpView(
      tester,
      sermon: const Sermon(
        id: 'no-audio',
        title: 'Notes only',
        speaker: 'Pastor',
        date: '2026-06-07',
        series: 'Sunday',
        primaryReference: 'John 15:5',
        duration: Duration(minutes: 30),
        summary: '',
        outline: [],
        references: [],
      ),
    );

    expect(
      find.text('Audio not uploaded yet. The notes and Scripture are below.'),
      findsOneWidget,
    );
    expect(find.byType(Slider), findsNothing);
    expect(find.byType(IconButton), findsNothing);
    expect(find.byType(OutlinedButton), findsNothing);
    expect(tester.getSize(find.byType(SermonPlayerView)).height, lessThan(90));
  });

  testWidgets('audio that failed to load keeps the player and its retry', (
    tester,
  ) async {
    var retries = 0;
    await pumpView(
      tester,
      loadError: 'offline',
      onRetryLoad: () => retries += 1,
    );

    expectFullPlayer();
    expect(find.text('Audio could not be loaded'), findsWidgets);
    await tester.tap(find.text('Retry'));
    expect(retries, 1);
  });

  testWidgets('loading audio keeps the player', (tester) async {
    await pumpView(tester, isLoadingSource: true);

    expectFullPlayer();
    expect(find.text('Loading audio'), findsOneWidget);
  });

  testWidgets('downloaded audio keeps the player', (tester) async {
    await pumpView(
      tester,
      loadedUrl: playerTestSermon.audioUrl,
      downloadState: const SermonAudioDownloadState.downloaded(
        filePath: '/offline/sermon.mp3',
        sizeBytes: 1024,
      ),
    );

    expectFullPlayer();
    expect(find.text('Saved offline'), findsOneWidget);
  });
}
