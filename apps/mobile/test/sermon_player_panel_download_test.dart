import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermon_audio_cache_manager.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_player_panel.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'sermon_player_test_support.dart';

void main() {
  late _FakeAudioCache cache;
  late LocalAppErrorReporter reporter;

  Future<void> pumpPanel(WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext-test'});
    final preferences = await SharedPreferences.getInstance();
    cache = _FakeAudioCache();
    reporter = LocalAppErrorReporter(logToConsole: false);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appErrorReporterProvider.overrideWithValue(reporter),
          memberSessionOverride(null),
          sharedPreferencesProvider.overrideWithValue(preferences),
          sermonAudioEngineFactoryProvider.overrideWithValue(
            FakeSermonAudioEngine.new,
          ),
          sermonProgressRepositoryProvider.overrideWithValue(
            _NoProgressRepository(),
          ),
          sermonAudioCacheManagerProvider.overrideWithValue(cache),
          sermonAudioDownloadProvider.overrideWith(
            (ref, query) => cache.states.stream,
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: Scaffold(
            body: SermonPlayerPanel(
              sermon: playerTestSermon,
              speed: 1,
              onSpeedPressed: () {},
            ),
          ),
        ),
      ),
    );
  }

  testWidgets('cancelling a download is not shown as a failure', (
    tester,
  ) async {
    await pumpPanel(tester);
    cache.states.add(const SermonAudioDownloadState.notDownloaded());
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Download for offline listening'));
    cache.states.add(const SermonAudioDownloadState.downloading(0.3));
    await tester.pump();
    await tester.pump();
    await tester.tap(find.byTooltip('Cancel download'));
    await tester.pump();
    await tester.pump();

    expect(
      find.text('Could not download sermon audio. Please try again.'),
      findsNothing,
    );
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('offline audio that cannot be removed is reported and the '
      'member is told', (tester) async {
    await pumpPanel(tester);
    cache.deleteError = const FileSystemException('index.json is read-only');
    cache.states.add(
      const SermonAudioDownloadState.downloaded(
        filePath: '/offline/sermon.mp3',
        sizeBytes: 1024,
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Remove offline audio'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Delete'));
    await tester.pumpAndSettle();

    expect(
      find.text('Could not remove the offline audio. Please try again.'),
      findsOneWidget,
    );
    expect(reporter.recentReports.map((report) => report.context), [
      'removing offline sermon audio',
    ]);
  });
}

/// Downloads that wait until the test cancels them, as the real cache does:
/// the running download fails with Dio's cancelled-request error.
class _FakeAudioCache implements SermonAudioCacheManager {
  final states = StreamController<SermonAudioDownloadState>.broadcast();
  Completer<File>? _download;
  Object? deleteError;

  @override
  Future<File> download(Sermon sermon) {
    return (_download = Completer<File>()).future;
  }

  @override
  void cancelDownload(String sermonId) {
    _download?.completeError(
      DioException.requestCancelled(
        requestOptions: RequestOptions(path: 'sermon.mp3'),
        reason: 'Cancelled by user',
      ),
    );
    states.add(const SermonAudioDownloadState.notDownloaded());
  }

  @override
  Future<void> delete(String sermonId) async {
    final error = deleteError;
    if (error != null) {
      throw error;
    }
  }

  @override
  Future<File?> resolveLocalFile(
    String sermonId, {
    String? expectedUrl,
  }) async => null;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _NoProgressRepository implements SermonProgressRepository {
  @override
  double savedSpeed() => 1;

  @override
  Future<String> Function() get accountKey =>
      () async => 'guest';

  @override
  Future<SermonLocalProgress> savedLocalProgress(
    String sermonId, {
    String? forAccount,
  }) async => const SermonLocalProgress(position: Duration.zero);

  @override
  Future<SermonRemoteProgress?> fetchRemoteProgress(
    String sermonId, {
    required String forAccount,
  }) async => null;

  @override
  dynamic noSuchMethod(Invocation invocation) => Future<void>.value();
}
