part of 'widget_test.dart';

Future<_TestHarness> _testApp({
  Map<String, Object> sharedPreferencesValues = const {},
  List<Override> providerOverrides = const [],
  Override? memberSession,
}) async {
  final prefs = await _testSharedPreferences(sharedPreferencesValues);
  final database = AppDatabase(openTestDatabaseConnection());

  return _TestHarness(
    database: database,
    sharedPreferences: prefs,
    widget: ProviderScope(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        appDatabaseProvider.overrideWithValue(database),
        appConfigProvider.overrideWithValue(_testAppConfig),
        memberSession ?? memberSessionOverride(null),
        studyRepositoryProvider.overrideWithValue(
          WidgetTestFakeStudyRepository(),
        ),
        ..._sermonLocalIoOverrides,
        ...providerOverrides,
      ],
      child: WalkWithApp(),
    ),
  );
}

Future<_TestHarness> _localizedApp({
  required Locale locale,
  TextScaler? textScaler,
  GoRouter? router,
  Map<String, Object> sharedPreferencesValues = const {},
  List<Override> providerOverrides = const [],
}) async {
  final prefs = await _testSharedPreferences(sharedPreferencesValues);
  final database = AppDatabase(openTestDatabaseConnection());

  return _TestHarness(
    database: database,
    sharedPreferences: prefs,
    widget: ProviderScope(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        appDatabaseProvider.overrideWithValue(database),
        appConfigProvider.overrideWithValue(_testAppConfig),
        memberSessionOverride(null),
        studyRepositoryProvider.overrideWithValue(
          WidgetTestFakeStudyRepository(),
        ),
        sermonsRepositoryProvider.overrideWithValue(_FakeSermonsRepository()),
        ..._sermonLocalIoOverrides,
        ...providerOverrides,
      ],
      child: MaterialApp.router(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        darkTheme: AppTheme.build(null, Brightness.dark),
        themeMode: ThemeMode.system,
        routerConfig: router ?? createAppRouter(),
        builder: textScaler == null
            ? null
            : (context, child) => MediaQuery(
                data: MediaQuery.of(context).copyWith(textScaler: textScaler),
                child: child ?? const SizedBox.shrink(),
              ),
      ),
    ),
  );
}

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

/// Sermon cards watch offline audio state, which lives under the app support
/// directory. Widget tests have no path_provider plugin, so they see a stable
/// "not downloaded" state; the cache manager has its own injectable root.
final List<Override> _sermonLocalIoOverrides = [
  sermonAudioDownloadProvider.overrideWith(
    (ref, query) =>
        Stream.value(const SermonAudioDownloadState.notDownloaded()),
  ),
  sermonAudioCacheStatsProvider.overrideWith(
    (ref) => const Stream<SermonAudioCacheStats>.empty(),
  ),
];

Future<SharedPreferences> _testSharedPreferences([
  Map<String, Object> values = const {},
]) async {
  SharedPreferences.setMockInitialValues(values);
  return SharedPreferences.getInstance();
}

Future<void> _pumpUntilFound(
  WidgetTester tester,
  Finder finder, {
  int maxPumps = 80,
}) async {
  for (var i = 0; i < maxPumps; i += 1) {
    await tester.pump(const Duration(milliseconds: 100));
    if (finder.evaluate().isNotEmpty) {
      return;
    }
  }
  final studyState = [
    if (find.byKey(const ValueKey('study-loading')).evaluate().isNotEmpty)
      'study-loading',
    if (find.byKey(const ValueKey('study-error')).evaluate().isNotEmpty)
      'study-error',
    if (find.byKey(const ValueKey('study-content')).evaluate().isNotEmpty)
      'study-content',
  ].join(', ');
  throw TestFailure(
    'Timed out waiting for $finder'
    '${studyState.isEmpty ? '' : ' (study state: $studyState)'}',
  );
}

/// [label] in the App's tab bar.
Finder _tabLabel(String label) {
  return find.descendant(
    of: find.byType(NavigationBar),
    matching: find.text(label),
  );
}

Future<void> _scrollUntilFound(
  WidgetTester tester,
  Finder finder, {
  int maxDrags = 20,
}) async {
  final scrollable = find.byType(Scrollable).first;
  for (var i = 0; i < maxDrags; i += 1) {
    if (finder.hitTestable().evaluate().isNotEmpty) {
      return;
    }
    await tester.drag(scrollable, const Offset(0, -360), warnIfMissed: false);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 250));
  }
  throw TestFailure('Timed out scrolling for $finder');
}

Future<void> _openBookChapterSheet(
  WidgetTester tester, {
  required String loadedLabel,
  required String bookName,
  required String chapterCountLabel,
}) async {
  await _pumpUntilFound(tester, find.byKey(const ValueKey('study-content')));
  if (find.text(loadedLabel).evaluate().isEmpty) {
    await _scrollUntilFound(tester, find.text(loadedLabel), maxDrags: 8);
  }
  await _scrollUntilFound(tester, find.text(bookName), maxDrags: 30);
  await tester.tap(find.text(bookName).hitTestable().first);
  // Book rows also show chapter counts, so wait for the chapter sheet itself.
  await _pumpUntilFound(
    tester,
    find.descendant(
      of: find.byType(BottomSheet),
      matching: find.text(chapterCountLabel),
    ),
  );
}

Future<void> _tapChapterButton(WidgetTester tester, String label) async {
  final button = find.widgetWithText(ChapterNumberCell, label);
  await tester.scrollUntilVisible(
    button,
    80,
    scrollable: find.byType(Scrollable).last,
  );
  await tester.pump(const Duration(milliseconds: 120));
  await tester.tap(button.hitTestable().first);
}

Future<void> _openSermonDetail(WidgetTester tester, String title) async {
  await _scrollUntilFound(tester, find.text(title));
  GoRouter.of(tester.element(find.text(title).hitTestable().first)).pushNamed(
    AppRouteNames.sermonDetail,
    pathParameters: {'sermonId': _sermonIdForTitle(title)},
  );
  await tester.pump();
}

String _sermonIdForTitle(String title) {
  for (final sermon in mock_sermons.sermons) {
    if (sermon.title == title) {
      return sermon.id;
    }
  }
  throw StateError('Unknown sermon title: $title');
}

Future<void> _scrollToTop(WidgetTester tester) async {
  final scrollable = find.byType(Scrollable).first;
  for (var i = 0; i < 6; i += 1) {
    await tester.drag(scrollable, const Offset(0, 520), warnIfMissed: false);
    await tester.pump(const Duration(milliseconds: 80));
  }
}

Widget _lifeDetailPresentationApp({
  LifePostDetailPresentationMode mode = LifePostDetailPresentationMode.sheet,
}) {
  final post = LifePost(
    id: 'life-detail-presentation',
    type: LifePostType.sunday,
    title: '本周主日崇拜',
    body: '上午 10:00 在 Main Sanctuary 敬拜。儿童主日学同步进行。',
    meta: '周日 10:00 AM',
    iconName: 'church',
    startsAt: DateTime.utc(2026, 6, 7, 17),
  );

  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (context, state) {
          return Scaffold(
            body: Center(
              child: Consumer(
                builder: (context, ref, child) {
                  return FilledButton(
                    onPressed: () => openLifePostDetail(context, ref, post),
                    child: const Text('Open detail'),
                  );
                },
              ),
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutePaths.lifePostDetail,
        name: AppRouteNames.lifePostDetail,
        builder: (context, state) {
          return LifePostDetailPage(postId: state.pathParameters['postId']!);
        },
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      // A guest: widget tests cannot read secure storage, so the session
      // would never finish restoring.
      memberSessionOverride(null),
      lifeRepositoryProvider.overrideWithValue(_SingleLifePostRepository(post)),
      lifePostDetailPresentationModeProvider.overrideWithValue(mode),
    ],
    child: MaterialApp.router(
      locale: const Locale('zh'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      routerConfig: router,
    ),
  );
}

class _FakeSermonsRepository implements SermonsRepository {
  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async {
    await Future<void>.delayed(Duration.zero);
    final query = request.query?.trim().toLowerCase();
    final sermons = query == null || query.isEmpty
        ? mock_sermons.sermons
        : mock_sermons.sermons
              .where((sermon) {
                return [
                  sermon.title,
                  sermon.speaker,
                  sermon.series,
                  sermon.primaryReference,
                  sermon.summary,
                ].join(' ').toLowerCase().contains(query);
              })
              .toList(growable: false);
    return sermons
        .where(
          (sermon) =>
              _matchesSermonFilter(sermon.speaker, request.speaker) &&
              _matchesSermonFilter(sermon.series, request.series) &&
              (request.topic == null ||
                  request.topic!.trim().isEmpty ||
                  sermon.topics.any(
                    (topic) => _matchesSermonFilter(topic, request.topic),
                  )),
        )
        .take(request.limit)
        .toList(growable: false);
  }

  @override
  Future<SermonDiscoveryFacets> getDiscoveryFacets() async {
    return const SermonDiscoveryFacets(
      speakers: ['Pastor David Chen'],
      series: ['罗马书系列'],
      topics: ['盼望', '苦难', '神的爱', '确据'],
    );
  }

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async* {
    yield await getSermons(request: request);
  }

  @override
  Future<Sermon?> getSermonById(String sermonId) async {
    await Future<void>.delayed(Duration.zero);
    for (final sermon in mock_sermons.sermons) {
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
  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async {
    await Future<void>.delayed(Duration.zero);
    final prefix = '$bookId.$chapter.';
    return mock_sermons.sermons
        .where((sermon) {
          return sermon.references.any((reference) {
            if (verseId != null && reference.verseId == verseId) {
              return true;
            }
            return reference.verseId.startsWith(prefix);
          });
        })
        .take(limit)
        .toList(growable: false);
  }
}

class _EmptySermonsRepository implements SermonsRepository {
  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async {
    await Future<void>.delayed(Duration.zero);
    return const [];
  }

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async* {
    yield const [];
  }

  @override
  Future<Sermon?> getSermonById(String sermonId) async => null;

  @override
  Stream<Sermon?> watchSermonById(String sermonId) async* {
    yield null;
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
  }) async {
    return const [];
  }
}

bool _matchesSermonFilter(String value, String? expected) {
  final cleanExpected = expected?.trim();
  return cleanExpected == null ||
      cleanExpected.isEmpty ||
      value.toLowerCase() == cleanExpected.toLowerCase();
}

class _TestHarness {
  const _TestHarness({
    required this.widget,
    required this.database,
    required this.sharedPreferences,
  });

  final Widget widget;
  final AppDatabase database;
  final SharedPreferences sharedPreferences;

  Future<void> seedBible({
    Iterable<String> verseTranslationIds = const [],
  }) async {}

  Future<void> close() => database.close();
}

class _SingleLifePostRepository extends LifeRepository {
  const _SingleLifePostRepository(
    this.post, {
    this.updateError,
    this.extraPosts = const [],
  });

  final LifePost post;
  final Object? updateError;
  final List<LifePost> extraPosts;

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    return [post, ...extraPosts].where((post) => post.id == postId).firstOrNull;
  }

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) async {
    return [post, ...extraPosts];
  }

  @override
  Future<LifePost?> getLatestBulletin({
    MemberSession? session,
    required LifePostListRequest request,
  }) async => selectLatestLifeBulletin(
    await getLifePosts(session: session, request: request),
  );

  @override
  Future<LifePost> markLifePostRead(
    String postId,
    MemberSession session,
  ) async {
    return post;
  }

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async {
    return post;
  }

  @override
  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async {
    final error = updateError;
    if (error != null) {
      throw error;
    }
    return post;
  }

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) async {
    return post;
  }

  @override
  Future<LifePost> checkInEventRegistration(
    String postId,
    MemberSession session,
  ) async {
    return post;
  }

  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) async {
    return post;
  }
}
