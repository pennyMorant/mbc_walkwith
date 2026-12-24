import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/life/data/dto/life_post_dto.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/data/remote/life_remote_data_source.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_loading_view.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/dto/sermon_discovery_facets_dto.dart';
import 'package:mbc_walkwith/features/sermons/data/dto/sermon_dto.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermons_local_data_source.dart';
import 'package:mbc_walkwith/features/sermons/data/remote/sermons_remote_data_source.dart';
import 'package:mbc_walkwith/features/sermons/data/sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/sermons/presentation/sermons_tab.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'life_test_fakes.dart';
import 'member_session_repository_fakes.dart' show waitUntil;
import 'member_session_test_support.dart';
import 'test_database.dart';

/// Android keeps the App running when the device language changes. Content
/// the backend localizes then loads again in the new language as a refresh:
/// open screens keep what they show, and what the member typed, until the
/// new language arrives, and no answer in the old language is cached.
void main() {
  /// A content locale other than the one the App starts in.
  String otherLocale(ProviderContainer container) =>
      container.read(appContentLocaleProvider) == 'es' ? 'en' : 'es';

  void switchTo(ProviderContainer container, String locale) => container
      .read(appContentLocaleProvider.notifier)
      .followDeviceLocales([Locale(locale)]);

  testWidgets('a Life post stays open with the note the member typed', (
    tester,
  ) async {
    late _LocalizedLifeRepository repository;
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWith(
            (ref) => repository = _LocalizedLifeRepository(
              ref.contentLocaleReader(),
            ),
          ),
        ],
        home: const LifePostDetailPage(postId: 'event-1'),
      ),
    );
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(
      tester.element(find.byType(LifePostDetailPage)),
    );
    final first = container.read(appContentLocaleProvider);
    final next = otherLocale(container);
    await tester.enterText(find.byType(TextField), 'Vegetarian meal');
    final content = tester.state(find.byType(LifePostDetailContent));
    final answer = repository.gate = Completer<void>();

    switchTo(container, next);
    await tester.pump();

    // Refreshing: the post in the old language, the form as it was.
    expect(repository.fetchedIn, [first, next]);
    expect(find.byType(LifeLoadingView), findsNothing);
    expect(find.text(_lifeTitles[first]!), findsOneWidget);
    expect(tester.state(find.byType(LifePostDetailContent)), same(content));

    answer.complete();
    await tester.pumpAndSettle();

    expect(find.text(_lifeTitles[next]!), findsOneWidget);
    expect(tester.state(find.byType(LifePostDetailContent)), same(content));
    expect(
      tester.widget<TextField>(find.byType(TextField)).controller!.text,
      'Vegetarian meal',
    );
  });

  testWidgets('the sermon list stays when it cannot load in the new language', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    final sermons = _OfflineAfterFirstSermons();
    await tester.pumpWidget(
      ProviderScope(
        retry: appProviderRetry,
        overrides: [
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          sharedPreferencesProvider.overrideWithValue(preferences),
          appDatabaseProvider.overrideWithValue(database),
          sermonAudioDownloadProvider.overrideWith(
            (ref, query) =>
                Stream.value(const SermonAudioDownloadState.notDownloaded()),
          ),
          sermonsRepositoryProvider.overrideWithValue(sermons),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const SermonsTab(),
        ),
      ),
    );
    await tester.pump();
    await tester.pump();
    // The latest sermon, on the focus card; the cards below leave it out.
    expect(find.text(_offlineSermon.title), findsOneWidget);
    final container = ProviderScope.containerOf(
      tester.element(find.byType(SermonsTab)),
    );

    // Offline, and a search result is not cached: nothing stands in.
    switchTo(container, otherLocale(container));
    // The refresh and both automatic retries fail.
    for (var step = 0; step < 6; step += 1) {
      await tester.pump(const Duration(milliseconds: 500));
      expect(
        find.text(_offlineSermon.title),
        findsOneWidget,
        reason: 'step $step',
      );
    }

    expect(sermons.listLoads, 4);
    expect(find.text('Sermons could not be loaded'), findsNothing);
    // The App refreshed on its own: only a failed pull says it kept them.
    expect(find.byType(SnackBar), findsNothing);
  });

  test('member posts keep their value while they load again', () async {
    final container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(lifeTestMember),
        lifeRepositoryProvider.overrideWithValue(
          FakeLifeRepository(posts: [lifeEventPost()]),
        ),
      ],
    );
    const request = LifePostListRequest();
    container.listen(lifePostListProvider(request), (_, _) {});
    container.listen(localAccountKeyProvider, (_, _) {});
    await container.read(lifePostListProvider(request).future);
    await container.read(localAccountKeyProvider.future);

    switchTo(container, otherLocale(container));
    final posts = container.read(lifePostListProvider(request));

    expect(posts.isRefreshing, isTrue);
    expect(
      posts.memberValueFor(container.read(localAccountKeyProvider)),
      hasLength(1),
    );
    await container.read(lifePostListProvider(request).future);
  });

  group('an answer in the old language arriving last', () {
    late AppDatabase database;
    setUp(() => database = AppDatabase(openTestDatabaseConnection()));
    tearDown(() => database.close());

    /// Starts [subscribe]'s request in the starting locale, switches the
    /// language, then answers the new request before the old one.
    Future<(String, ProviderContainer)> answerOutOfOrder(
      List<Override> overrides,
      _GatedAnswers answers,
      void Function(ProviderContainer) subscribe,
    ) async {
      final container = ProviderContainer.test(
        overrides: [
          appDatabaseProvider.overrideWithValue(database),
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          memberSessionOverride(null),
          ...overrides,
        ],
      );
      subscribe(container);
      final first = container.read(appContentLocaleProvider);
      final next = otherLocale(container);
      await waitUntil(() => answers.pending.isNotEmpty);
      expect(answers.pending.keys, [first]);
      switchTo(container, next);
      await waitUntil(() => answers.pending.length == 2);
      answers.answer(next);
      await _settle();
      answers.answer(first);
      await _settle();
      return (next, container);
    }

    test('keeps the new language in the sermon cache', () async {
      final remote = _GatedSermons();
      final (next, container) = await answerOutOfOrder(
        [
          sermonsRemoteDataSourceProvider.overrideWith(
            (ref) => remote..contentLocale = ref.contentLocaleReader(),
          ),
        ],
        remote,
        (container) => container.listen(sermonByIdProvider('s1'), (_, _) {}),
      );
      final local = SermonsLocalDataSource(database: database);

      expect(
        container.read(sermonByIdProvider('s1')).value?.title,
        'title-$next',
      );
      expect((await local.fetchSermonById('s1'))?.title, 'title-$next');
    });

    test('keeps the new language in the sermon list cache', () async {
      final remote = _GatedSermons();
      const request = SermonListRequest();
      final (next, container) = await answerOutOfOrder(
        [
          sermonsRemoteDataSourceProvider.overrideWith(
            (ref) => remote..contentLocale = ref.contentLocaleReader(),
          ),
        ],
        remote,
        (container) => container.listen(sermonsProvider(request), (_, _) {}),
      );
      final local = SermonsLocalDataSource(database: database);

      expect(
        container.read(sermonsProvider(request)).value?.single.title,
        'title-$next',
      );
      expect(
        (await local.fetchSermons(request: request)).single.title,
        'title-$next',
      );
    });

    test('keeps the new language in the Life cache', () async {
      final remote = _GatedLifePosts();
      final (next, container) = await answerOutOfOrder(
        [
          lifeRemoteDataSourceProvider.overrideWith(
            (ref) => remote..contentLocale = ref.contentLocaleReader(),
          ),
        ],
        remote,
        (container) => container.listen(lifePostByIdProvider('p1'), (_, _) {}),
      );

      expect(
        container.read(lifePostByIdProvider('p1')).value?.value?.title,
        'title-$next',
      );
      final cached = await container
          .read(lifeLocalDataSourceProvider)
          .fetchLifePostById('p1');
      expect(cached?.title, 'title-$next');
    });
  });
}

const _lifeTitles = {'en': 'Church picnic', 'es': 'Picnic de la iglesia'};

const _offlineSermon = Sermon(
  id: 's1',
  title: 'Hope in suffering',
  speaker: 'Pastor',
  date: '2026-12-20',
  series: '',
  primaryReference: '',
  duration: Duration(minutes: 30),
  summary: '',
  outline: [],
  references: [],
);

/// Lists [_offlineSermon] once; then the network is gone and the list has no
/// cached copy.
class _OfflineAfterFirstSermons implements SermonsRepository {
  int listLoads = 0;

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async* {
    listLoads += 1;
    if (listLoads > 1) {
      throw const ApiError(
        message: 'Failed host lookup',
        code: ApiError.networkRequestFailedCode,
        category: ApiErrorCategory.network,
        retryable: true,
      );
    }
    yield const [_offlineSermon];
  }

  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) => throw UnimplementedError();

  @override
  Future<Sermon?> getSermonById(String sermonId) => throw UnimplementedError();

  @override
  Stream<Sermon?> watchSermonById(String sermonId) =>
      throw UnimplementedError();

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

Future<void> _settle() =>
    Future<void>.delayed(const Duration(milliseconds: 20));

/// Life posts in the locale each request is sent in; a request waits for
/// [gate] when one is set.
class _LocalizedLifeRepository extends FakeLifeRepository {
  _LocalizedLifeRepository(this.contentLocale);

  final String Function() contentLocale;
  final fetchedIn = <String>[];
  Completer<void>? gate;

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    final locale = contentLocale();
    fetchedIn.add(locale);
    await gate?.future;
    final post = lifeEventPost();
    return LifePost(
      id: post.id,
      type: post.type,
      title: _lifeTitles[locale]!,
      body: post.body,
      meta: post.meta,
      iconName: post.iconName,
      startsAt: post.startsAt,
      isRead: true,
      registrationEnabled: true,
      registrationCapacity: post.registrationCapacity,
      registrationSummary: post.registrationSummary,
    );
  }
}

/// Requests that wait until the test answers them, each by the content
/// locale it was sent in, as the backend localizes by `Accept-Language`.
mixin _GatedAnswers {
  late String Function() contentLocale;
  final pending = <String, Completer<void>>{};

  Future<String> send() async {
    final locale = contentLocale();
    await (pending[locale] = Completer<void>()).future;
    return 'title-$locale';
  }

  void answer(String locale) => pending[locale]!.complete();
}

class _GatedSermons with _GatedAnswers implements SermonsRemoteDataSource {
  @override
  Future<List<SermonDto>> fetchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async => [_sermon(await send())];

  @override
  Future<SermonDto?> fetchSermonById(String sermonId) async =>
      _sermon(await send());

  @override
  Future<SermonDiscoveryFacetsDto> fetchDiscoveryFacets() async =>
      const SermonDiscoveryFacetsDto();

  @override
  Future<List<SermonDto>> fetchRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async => const [];

  SermonDto _sermon(String title) => SermonDto(
    id: 's1',
    title: title,
    speaker: 'Pastor',
    date: '2026-05-24',
    series: '',
    topics: const [],
    primaryReference: '',
    durationSeconds: 1800,
    summary: '',
    outline: const [],
    references: const [],
  );
}

class _GatedLifePosts with _GatedAnswers implements LifeRemoteDataSource {
  @override
  Future<LifePostDto?> fetchLifePostById(
    String postId, {
    String? accessToken,
  }) async => LifePostDto(
    id: 'p1',
    type: LifePostType.announcement,
    title: await send(),
    body: '',
    meta: '',
    iconName: 'campaign',
    visibility: VisibilityLevel.public,
    status: LifePostStatus.published,
    updatedAt: '2026-05-29T19:30:00.000Z',
  );

  @override
  Object? noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
