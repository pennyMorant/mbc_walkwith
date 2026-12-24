import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/life/data/dto/life_post_dto.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/data/local/life_local_data_source.dart';
import 'package:mbc_walkwith/features/life/data/remote/life_remote_data_source.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_classification.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/features/life/presentation/my_event_registrations_page.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'test_database.dart';

/// The offline Life cache holds content and registration settings only.
/// When the backend cannot be reached it stands in for content, never for
/// what the member did, and an empty cache never reads as "nothing
/// published".
void main() {
  late AppDatabase database;
  late LifeLocalDataSource local;

  setUp(() {
    database = AppDatabase(openTestDatabaseConnection());
    local = LifeLocalDataSource(database: database);
  });
  tearDown(() => database.close());

  CachedLifeRepository repository(_Remote remote) => CachedLifeRepository(
    remoteDataSource: remote,
    localDataSource: local,
    errorReporter: LocalAppErrorReporter(logToConsole: false),
  );

  /// An earlier App run loaded the member's registration; its content went
  /// into the offline cache.
  Future<void> cacheRegisteredEvent() async {
    final posts = await repository(_Remote(posts: [_registeredEvent]))
        .getLifePosts(session: lifeTestMember, request: _registrations);
    expect(posts.single.registrationSummary?.isRegistered, isTrue);
  }

  test('a request for member state fails offline instead of serving '
      'content without it', () async {
    await cacheRegisteredEvent();
    final offline = repository(_Remote(offline: true));

    await expectLater(
      offline.getLifePosts(session: lifeTestMember, request: _registrations),
      throwsA(isA<ApiError>()),
    );
    // A content feed still reads the same cached post.
    final feed = await offline.getLifePosts(
      session: lifeTestMember,
      request: const LifePostListRequest(limit: 100, loadAll: true),
    );
    expect(feed.single.id, 'event-1');
  });

  testWidgets('my registrations offline after a restart shows the failure '
      'with a retry, not "no registrations"', (tester) async {
    await tester.runAsync(cacheRegisteredEvent);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(
            repository(_Remote(offline: true)),
          ),
        ],
        home: const MyEventRegistrationsPage(),
      ),
    );
    for (var i = 0; i < 5; i++) {
      await tester.runAsync(() => Future<void>.delayed(Duration.zero));
      await tester.pump();
    }

    expect(
      find.text('Your event registrations will appear here.'),
      findsNothing,
    );
    expect(find.text('Retry'), findsOneWidget);
  });

  testWidgets('a registration change that got no answer leaves my '
      'registrations as they were', (tester) async {
    Future<void> settle() async {
      for (var i = 0; i < 5; i++) {
        await tester.runAsync(() => Future<void>.delayed(Duration.zero));
        await tester.pumpAndSettle();
      }
    }

    // Tall enough for the whole detail in the half-height sheet.
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final remote = _Remote(posts: [_registeredEvent]);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(repository(remote)),
        ],
        home: const MyEventRegistrationsPage(),
      ),
    );
    await settle();
    await tester.tap(find.text('Church picnic'));
    await settle();

    // The connection drops before the member cancels in the detail sheet.
    remote.offline = true;
    await tester.tap(find.text('Cancel registration'));
    await settle();
    expect(remote.cancels, 1);
    // The detail shows the member's last copy: still registered.
    expect(find.text('You are registered'), findsOneWidget);
    await tester.tapAt(const Offset(10, 10));
    await settle();

    expect(find.text('Church picnic'), findsOneWidget);
    expect(find.text('Retry'), findsNothing);
  });

  test('the bulletin fails offline when none is cached', () async {
    final offline = repository(_Remote(offline: true));

    await expectLater(
      offline.getLatestBulletin(request: _thisWeek),
      throwsA(isA<ApiError>()),
    );
  });

  test('the bulletin offline is the cached one when there is one', () async {
    await repository(_Remote(posts: [_bulletin]))
        .getLifePosts(request: const LifePostListRequest(loadAll: true));
    final offline = repository(_Remote(offline: true));

    final bulletin = await offline.getLatestBulletin(request: _thisWeek);

    expect(bulletin?.id, 'bulletin-1');
  });

  test('a week without a bulletin is still no bulletin', () async {
    final online = repository(_Remote());

    expect(await online.getLatestBulletin(request: _thisWeek), isNull);
  });

  test('registration settings come from the content cache for every reader, '
      'so offline sections do not depend on what is in memory', () async {
    const feed = LifePostListRequest(limit: 100, loadAll: true);
    await repository(_Remote(posts: [_registrableAnnouncement]))
        .getLifePosts(session: lifeTestMember, request: feed);

    // A new repository is the next App start: nothing is in memory.
    final offline = repository(_Remote(offline: true));
    for (final session in [null, lifeTestMember]) {
      final post = (await offline.getLifePosts(
        session: session,
        request: feed,
      )).single;
      expect(lifePostIsEventLike(post), isTrue, reason: '$session');
      expect(post.registrationEnabled, isTrue);
      expect(post.registrationCapacity, 30);
      expect(
        post.registrationDeadline?.toUtc(),
        DateTime.utc(2026, 12, 26, 18),
      );
      expect(post.registrationAllowCancellation, isFalse);
      expect(post.registrationMaxPartySize, 3);
      // Spots and the member's registration are never cached.
      expect(post.registrationSummary, isNull);
    }
  });

  testWidgets('an offline post detail says the registration status is not '
      'available instead of offering registration', (tester) async {
    await tester.runAsync(
      () => repository(_Remote(posts: [_registrableAnnouncement])).getLifePosts(
        session: lifeTestMember,
        request: const LifePostListRequest(loadAll: true),
      ),
    );
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(
            repository(_Remote(offline: true)),
          ),
        ],
        home: const LifePostDetailPage(postId: 'announce-1'),
      ),
    );
    for (var i = 0; i < 5; i++) {
      await tester.runAsync(() => Future<void>.delayed(Duration.zero));
      await tester.pump();
    }

    expect(find.text('Event registration'), findsOneWidget);
    expect(find.textContaining('not available offline'), findsOneWidget);
    expect(find.text('Register'), findsNothing);
  });
}

const _registrableAnnouncement = LifePostDto(
  id: 'announce-1',
  type: LifePostType.announcement,
  title: 'Retreat sign-up',
  body: 'Sign up for the retreat.',
  meta: '',
  iconName: 'event',
  startsAt: '2026-12-27T18:00:00.000Z',
  updatedAt: '2026-12-01T18:00:00.000Z',
  registrationEnabled: true,
  registrationCapacity: 30,
  registrationDeadline: '2026-12-26T18:00:00.000Z',
  registrationAllowCancellation: false,
  registrationMaxPartySize: 3,
  registrationSummary: EventRegistrationSummaryDto(
    enabled: true,
    capacity: 30,
    registeredCount: 2,
    remainingCount: 28,
    myRegistrationStatus: EventRegistrationStatus.confirmed,
    myPartySize: 2,
    myNote: 'Vegetarian',
  ),
  isRead: true,
);

const _registrations = LifePostListRequest(
  limit: 100,
  loadAll: true,
  memberStateRequired: true,
);

final _thisWeek = LifePostListRequest(
  from: DateTime.utc(2026, 12, 20),
  to: DateTime.utc(2026, 12, 27),
);

const _registeredEvent = LifePostDto(
  id: 'event-1',
  type: LifePostType.event,
  title: 'Church picnic',
  body: 'Bring a friend.',
  meta: '',
  iconName: 'event',
  startsAt: '2026-12-27T18:00:00.000Z',
  updatedAt: '2026-12-01T18:00:00.000Z',
  visibility: VisibilityLevel.members,
  registrationEnabled: true,
  registrationCapacity: 40,
  registrationSummary: EventRegistrationSummaryDto(
    enabled: true,
    capacity: 40,
    registeredCount: 1,
    remainingCount: 39,
    myRegistrationStatus: EventRegistrationStatus.confirmed,
    myPartySize: 1,
  ),
  isRead: true,
);

const _bulletin = LifePostDto(
  id: 'bulletin-1',
  type: LifePostType.weeklyBulletin,
  title: 'This week',
  body: 'Worship at 10.',
  meta: '',
  iconName: 'bulletin',
  startsAt: '2026-12-21T16:00:00.000Z',
  updatedAt: '2026-12-18T18:00:00.000Z',
  visibility: VisibilityLevel.public,
  isRead: true,
);

/// The backend: answers reads with [posts], or with no answer at all when
/// [offline].
class _Remote extends LifeRemoteDataSource {
  _Remote({this.posts = const [], this.offline = false});

  final List<LifePostDto> posts;
  bool offline;
  int cancels = 0;

  Never _noAnswer() => throw apiErrorFromDioException(
    DioException.connectionError(
      requestOptions: RequestOptions(path: '/member/life/posts'),
      reason: 'Failed host lookup',
    ),
  );

  @override
  Future<List<LifePostDto>> fetchLifePosts({
    String? accessToken,
    LifePostListRequest request = const LifePostListRequest(),
  }) async => offline ? _noAnswer() : posts;

  @override
  Future<LifePostDto?> fetchLatestBulletin({
    String? accessToken,
    required LifePostListRequest request,
  }) async => offline ? _noAnswer() : null;

  @override
  Future<LifePostDto?> fetchLifePostById(
    String postId, {
    String? accessToken,
  }) async => offline
      ? _noAnswer()
      : posts.where((post) => post.id == postId).firstOrNull;

  @override
  Future<LifePostDto> markLifePostRead(String postId, String accessToken) =>
      throw UnimplementedError();

  @override
  Future<LifePostDto> registerForEvent(
    String postId,
    String accessToken, {
    required int partySize,
    String? note,
  }) => throw UnimplementedError();

  @override
  Future<LifePostDto> updateEventRegistration(
    String postId,
    String accessToken, {
    required int partySize,
    String? note,
  }) => throw UnimplementedError();

  @override
  Future<LifePostDto> cancelEventRegistration(
    String postId,
    String accessToken,
  ) async {
    cancels += 1;
    return offline ? _noAnswer() : throw UnimplementedError();
  }

  @override
  Future<LifePostDto> checkInEventRegistration(
    String postId,
    String accessToken,
  ) => throw UnimplementedError();

  @override
  Future<LifePostDto> checkInEventRegistrationWithCode(
    String code,
    String accessToken,
  ) => throw UnimplementedError();
}
