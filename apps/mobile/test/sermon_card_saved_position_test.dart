import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_focus.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_list_content.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'sermon_player_test_support.dart';

/// Sermon cards read the saved position from the progress repository's local
/// store as it changes, so a position the player saves, clears or takes from
/// the server shows as soon as the member is back on the list.
void main() {
  testWidgets('a sermon card follows the saved position', (tester) async {
    final (repository, database) = (await tester.runAsync(
      createPlayerTestRepository,
    ))!;
    addTearDown(() => tester.runAsync(database.close));

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sermonProgressRepositoryProvider.overrideWithValue(repository),
          localAccountKeyProvider.overrideWith((ref) async => 'guest'),
          sermonAudioDownloadProvider.overrideWith(
            (ref, query) =>
                Stream.value(const SermonAudioDownloadState.notDownloaded()),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: Scaffold(
            body: CustomScrollView(
              slivers: [
                SermonCardSliverList(
                  sermons: const [playerTestSermon],
                  player: SermonPlayerSnapshot.idle,
                  onSermonSelected: (_) {},
                ),
              ],
            ),
          ),
        ),
      ),
    );
    await _settle(tester);
    expect(find.textContaining('Listened'), findsNothing);

    // The player saves a position while the list is not on screen.
    await tester.runAsync(
      () => repository.savePosition(
        sermonId: playerTestSermon.id,
        position: const Duration(minutes: 6),
        forAccount: 'guest',
      ),
    );
    await _settle(tester);
    expect(find.text('Listened 6 min'), findsOneWidget);

    // Newer progress from the server, which the player writes locally.
    await tester.runAsync(
      () => repository.applyRemoteProgress(
        SermonRemoteProgress(
          sermonId: playerTestSermon.id,
          position: const Duration(minutes: 12),
          completed: false,
          updatedAt: DateTime.now().toUtc().add(const Duration(minutes: 1)),
        ),
        forAccount: 'guest',
      ),
    );
    await _settle(tester);
    expect(find.text('Listened 12 min'), findsOneWidget);

    // Finishing the sermon clears it.
    await tester.runAsync(
      () => repository.clearPosition(playerTestSermon.id, forAccount: 'guest'),
    );
    await _settle(tester);
    expect(find.textContaining('Listened'), findsNothing);
  });
}

/// Lets the database answer and its watch emit.
Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 5; i += 1) {
    await tester.runAsync(() => Future<void>.delayed(Duration.zero));
    await tester.pump();
  }
}
