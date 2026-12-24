import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/data/sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/sermons/presentation/sermons_tab.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'sermon_player_test_support.dart';

/// Five sermons, newest first, the first four with audio.
final List<Sermon> tabSermons = [
  for (var index = 0; index < 5; index += 1)
    Sermon(
      id: 'tab-sermon-$index',
      title: 'Tab sermon $index',
      speaker: 'Pastor $index',
      date: const [
        '2026-06-28',
        '2026-06-21',
        '2026-06-14',
        '2026-06-07',
        '2026-05-31',
      ][index],
      series: 'Romans',
      primaryReference: 'Romans 8:$index',
      duration: const Duration(minutes: 40),
      summary: 'Summary $index.',
      outline: const [],
      references: const [],
      audioUrl: index < 4 ? 'https://example.com/tab-$index.mp3' : null,
    ),
];

/// Lists [sermons] for each request the way the backend does (newest first,
/// within the month, at most the limit) and records every request.
class RecordingSermonsRepository implements SermonsRepository {
  RecordingSermonsRepository([List<Sermon>? sermons, this.ignoresDates = false])
    : sermons = sermons ?? tabSermons;

  final List<Sermon> sermons;

  /// Answers every month with the same sermons.
  final bool ignoresDates;
  final requests = <SermonListRequest>[];

  SermonListRequest get lastRequest => requests.last;

  List<Sermon> _answer(SermonListRequest request) {
    return sermons
        .where((sermon) {
          final date = DateTime.parse(sermon.date);
          return ignoresDates ||
              (request.from == null || !date.isBefore(request.from!)) &&
                  (request.to == null || date.isBefore(request.to!));
        })
        .take(request.limit)
        .toList();
  }

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) {
    requests.add(request);
    return Stream.value(_answer(request));
  }

  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async => _answer(request);

  @override
  Future<Sermon?> getSermonById(String sermonId) async {
    for (final sermon in sermons) {
      if (sermon.id == sermonId) {
        return sermon;
      }
    }
    return null;
  }

  @override
  Stream<Sermon?> watchSermonById(String sermonId) async* {
    yield await getSermonById(sermonId);
  }

  @override
  Future<SermonDiscoveryFacets> getDiscoveryFacets() async =>
      const SermonDiscoveryFacets();

  @override
  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async => const [];
}

/// Progress kept in memory for the guest: saved positions, the recently
/// played sermon, and nothing on the server.
class MemoryProgressRepository implements SermonProgressRepository {
  MemoryProgressRepository({
    this.recentPlayed,
    Map<String, Duration>? positions,
  }) : positions = positions ?? {};

  String? recentPlayed;
  final Map<String, Duration> positions;

  @override
  double savedSpeed() => 1;

  @override
  Future<String> Function() get accountKey =>
      () async => 'guest';

  @override
  Future<SermonLocalProgress> savedLocalProgress(
    String sermonId, {
    String? forAccount,
  }) async =>
      SermonLocalProgress(position: positions[sermonId] ?? Duration.zero);

  @override
  Stream<Duration> watchSavedPosition(String sermonId) =>
      Stream.value(positions[sermonId] ?? Duration.zero);

  @override
  String? recentPlayedSermonId(String accountKey) => recentPlayed;

  @override
  Future<void> saveRecentPlayedSermonId(
    String sermonId, {
    String? forAccount,
  }) async {
    recentPlayed = sermonId;
  }

  @override
  Future<SermonRemoteProgress?> fetchRemoteProgress(
    String sermonId, {
    required String forAccount,
  }) async => null;

  @override
  dynamic noSuchMethod(Invocation invocation) => Future<void>.value();
}

/// Pumps the sermons tab as a guest with [repository], an in-memory
/// [progress] store and a fake audio [engine].
Future<void> pumpSermonsTab(
  WidgetTester tester, {
  required SermonsRepository repository,
  MemoryProgressRepository? progress,
  FakeSermonAudioEngine? engine,
  Locale locale = const Locale('en'),
  double textScale = 1,
  Size size = const Size(393, 852),
  bool showDiscoveryControls = false,
  bool disableAnimations = false,
  List<Override> overrides = const [],
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  SharedPreferences.setMockInitialValues({'external_user_id': 'ext-test'});
  final preferences = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(null),
        sermonsRepositoryProvider.overrideWithValue(repository),
        sermonProgressRepositoryProvider.overrideWithValue(
          progress ?? MemoryProgressRepository(),
        ),
        sermonAudioEngineFactoryProvider.overrideWithValue(
          () => engine ?? FakeSermonAudioEngine(),
        ),
        sermonAudioDownloadProvider.overrideWith(
          (ref, query) =>
              Stream.value(const SermonAudioDownloadState.notDownloaded()),
        ),
        ...overrides,
      ],
      child: MaterialApp.router(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(
            textScaler: TextScaler.linear(textScale),
            disableAnimations: disableAnimations,
          ),
          child: child!,
        ),
        routerConfig: GoRouter(
          routes: [
            GoRoute(
              path: '/',
              builder: (context, state) =>
                  SermonsTab(showDiscoveryControls: showDiscoveryControls),
            ),
            GoRoute(
              path: '/sermons/:sermonId',
              name: AppRouteNames.sermonDetail,
              builder: (context, state) => Scaffold(
                body: Text('Detail ${state.pathParameters['sermonId']}'),
              ),
            ),
          ],
        ),
      ),
    ),
  );
  await settleTab(tester);
}

/// Lets the providers answer and the sheet animations finish.
Future<void> settleTab(WidgetTester tester) async {
  for (var frame = 0; frame < 6; frame += 1) {
    await tester.pump(const Duration(milliseconds: 50));
  }
  await tester.pumpAndSettle();
}
