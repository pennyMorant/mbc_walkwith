import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_discussion_guide_repository.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/data/sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discussion_guide.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/sermons/presentation/sermon_detail_page.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_loading_view.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'sermon_player_test_support.dart';

/// The sermon page keeps the sermon a member is reading or listening to
/// when the App language changes while offline: no loading view or error
/// view takes its place while the refresh retries and after it fails.
void main() {
  testWidgets('the sermon stays when it cannot load in a new App language', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext-test'});
    final preferences = await SharedPreferences.getInstance();
    final sermons = _OfflineAfterFirstSermon();
    await tester.pumpWidget(
      ProviderScope(
        retry: appProviderRetry,
        overrides: [
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          memberSessionOverride(null),
          sharedPreferencesProvider.overrideWithValue(preferences),
          sermonsRepositoryProvider.overrideWithValue(sermons),
          sermonDiscussionGuideRepositoryProvider.overrideWithValue(
            const _NoGuide(),
          ),
          sermonAudioEngineFactoryProvider.overrideWithValue(
            FakeSermonAudioEngine.new,
          ),
          sermonProgressRepositoryProvider.overrideWithValue(_NoProgress()),
          sermonAudioDownloadProvider.overrideWith(
            (ref, query) =>
                Stream.value(const SermonAudioDownloadState.notDownloaded()),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: SermonDetailPage(sermonId: playerTestSermon.id),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(playerTestSermon.title), findsWidgets);

    // The device language changes while the App is offline.
    ProviderScope.containerOf(tester.element(find.byType(SermonDetailPage)))
        .read(appContentLocaleProvider.notifier)
        .followDeviceLocales(const [Locale('ja'), Locale('es')]);
    // The refresh and both automatic retries fail.
    for (var step = 0; step < 6; step += 1) {
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.byType(SermonLoadingView), findsNothing, reason: '$step');
      expect(
        find.text(playerTestSermon.title),
        findsWidgets,
        reason: 'step $step',
      );
    }
    await tester.pumpAndSettle();

    expect(sermons.loads, 4);
    expect(find.text(playerTestSermon.title), findsWidgets);
    expect(find.text('Sermons could not be loaded'), findsNothing);
  });
}

/// Shows [playerTestSermon] once; then the network is gone and nothing is
/// cached for the new language.
class _OfflineAfterFirstSermon extends SermonsRepository {
  int loads = 0;

  @override
  Stream<Sermon?> watchSermonById(String sermonId) async* {
    loads += 1;
    if (loads > 1) {
      throw const ApiError(
        message: 'Failed host lookup',
        code: ApiError.networkRequestFailedCode,
        category: ApiErrorCategory.network,
        retryable: true,
      );
    }
    yield playerTestSermon;
  }

  @override
  Future<Sermon?> getSermonById(String sermonId) => throw UnimplementedError();

  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) => throw UnimplementedError();

  @override
  Future<SermonDiscoveryFacets> getDiscoveryFacets() =>
      throw UnimplementedError();

  @override
  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) => throw UnimplementedError();
}

class _NoGuide implements SermonDiscussionGuideRepository {
  const _NoGuide();

  @override
  Future<SermonDiscussionGuide?> getGuideForSermon(String sermonId) async =>
      null;

  @override
  Future<SermonDiscussionResponse> createResponse({
    required String clientRequestId,
    required String guideId,
    required SermonDiscussionIdentity identity,
    required String content,
    String? questionId,
  }) => throw UnimplementedError();
}

class _NoProgress implements SermonProgressRepository {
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
