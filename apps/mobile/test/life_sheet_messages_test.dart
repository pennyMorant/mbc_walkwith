import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_sheet.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/presentation/my_serving_page.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// A modal sheet covers the page's Scaffold, so a SnackBar shown there sits
/// under the sheet. What an action started in a sheet did shows in the
/// sheet.
void main() {
  Future<void> openDetailSheet(
    WidgetTester tester, {
    required LifeRepository repository,
    List<Override> overrides = const [],
  }) async {
    tester.view.physicalSize = const Size(1500, 2796);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(repository),
          ...overrides,
        ],
        home: Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: TextButton(
                onPressed: () =>
                    LifePostDetailSheet.show(context, postId: 'event-1'),
                child: const Text('Open sheet'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open sheet'));
    await tester.pumpAndSettle();
  }

  Future<void> tapInSheet(WidgetTester tester, String label) async {
    final button = find.text(label);
    await tester.ensureVisible(button);
    await tester.pumpAndSettle();
    await tester.tap(button);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 750));
  }

  testWidgets('a registration failure shows on top of the detail sheet', (
    tester,
  ) async {
    await openDetailSheet(
      tester,
      repository: FakeLifeRepository(
        posts: [lifeEventPost()],
        writeError: _capacityFull,
      ),
    );

    await tapInSheet(tester, 'Register');

    expect(find.text('Registration is full.'), findsOneWidget);
    _expectVisibleInSheet(tester, find.byType(SnackBar));
  });

  testWidgets('a registration success shows on top of the detail sheet', (
    tester,
  ) async {
    await openDetailSheet(
      tester,
      repository: _RegisteringRepository(lifeEventPost()),
    );

    await tapInSheet(tester, 'Register');

    expect(find.text('Registration confirmed.'), findsOneWidget);
    _expectVisibleInSheet(tester, find.byType(SnackBar));
  });

  testWidgets('a link that cannot open says so on top of the detail sheet', (
    tester,
  ) async {
    await openDetailSheet(
      tester,
      repository: FakeLifeRepository(posts: [_linkPost]),
      overrides: [
        externalLinkServiceProvider.overrideWithValue(
          const _UnavailableLinkService(),
        ),
      ],
    );

    await tapInSheet(tester, 'Sign up online');

    expect(
      find.text('This link could not be opened. Please try again.'),
      findsOneWidget,
    );
    _expectVisibleInSheet(tester, find.byType(SnackBar));
  });

  testWidgets('a failed availability save shows inside the sheet', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1500, 2796);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          servingRepositoryProvider.overrideWithValue(
            FakeServingRepository(
              writeError: const ApiError(
                message: 'Availability overlaps an existing record.',
                code: 'serving_availability_conflict',
              ),
            ),
          ),
        ],
        home: const MyServingPage(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Availability'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add availability'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Save availability'));
    await tester.pumpAndSettle();

    final message = find.text('Availability overlaps an existing record.');
    expect(message, findsOneWidget);
    expect(find.byType(SnackBar), findsNothing);
    _expectVisibleInSheet(tester, message);
  });

  testWidgets('a registration refused with refresh reloads the event', (
    tester,
  ) async {
    final repository = _ReloadingRepository(
      first: lifeEventPost(),
      reloaded: _fullEvent,
      writeError: _capacityFull,
    );
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(repository),
        ],
        home: const LifePostDetailPage(postId: 'event-1'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('40 spots left'), findsOneWidget);

    await tester.ensureVisible(find.text('Register'));
    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();

    expect(repository.detailReads, 2);
    expect(find.text('40 spots left'), findsNothing);
    expect(find.text('40/40 registered'), findsOneWidget);
  });

  testWidgets('an event removed since the sheet opened offers back, which '
      'closes the sheet', (tester) async {
    await openDetailSheet(
      tester,
      repository: _ReloadingRepository(
        first: lifeEventPost(),
        reloaded: null,
        writeError: _eventNotFound,
      ),
    );

    await tapInSheet(tester, 'Register');
    await tester.pumpAndSettle();
    expect(find.text('This post is no longer available'), findsOneWidget);
    expect(find.text('Retry'), findsNothing);

    await tester.tap(find.text('Back'));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsNothing);
    expect(find.text('Open sheet'), findsOneWidget);
  });

  testWidgets('a registration refused without refresh keeps the event', (
    tester,
  ) async {
    final repository = _ReloadingRepository(
      first: lifeEventPost(),
      reloaded: _fullEvent,
      writeError: _sessionEnded,
    );
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(repository),
        ],
        home: const LifePostDetailPage(postId: 'event-1'),
      ),
    );
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Register'));
    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();

    expect(repository.detailReads, 1);
    expect(find.text('40 spots left'), findsOneWidget);
  });
}

/// [target] is inside the modal sheet, and a tap on it reaches it rather
/// than something drawn over it.
void _expectVisibleInSheet(WidgetTester tester, Finder target) {
  expect(
    find.descendant(of: find.byType(BottomSheet), matching: target),
    findsOneWidget,
  );
  final result = HitTestResult();
  WidgetsBinding.instance.hitTestInView(
    result,
    tester.getCenter(target),
    tester.view.viewId,
  );
  final targetRender = tester.renderObject(target);
  final hit = result.path.any((entry) {
    var node = entry.target is RenderObject
        ? entry.target as RenderObject?
        : null;
    while (node != null) {
      if (identical(node, targetRender)) return true;
      node = node.parent;
    }
    return false;
  });
  expect(hit, isTrue, reason: 'something covers it');
}

const _capacityFull = ApiError(
  message: 'Event registration is full.',
  statusCode: 409,
  code: 'event_capacity_full',
  category: ApiErrorCategory.stateConflict,
  retryable: false,
  nextAction: 'refresh',
);

const _eventNotFound = ApiError(
  message: 'Event not found.',
  statusCode: 404,
  code: 'event_not_found',
  category: ApiErrorCategory.notFound,
  retryable: false,
  nextAction: 'refresh',
);

const _sessionEnded = ApiError(
  message: 'Member session is invalid.',
  statusCode: 401,
  code: 'member_session_invalid',
  category: ApiErrorCategory.authenticationRequired,
  retryable: false,
  nextAction: 'sign_in',
);

final _fullEvent = LifePost(
  id: 'event-1',
  type: LifePostType.event,
  title: 'Church picnic',
  body: 'Bring a friend.',
  meta: '',
  iconName: 'event',
  startsAt: DateTime.utc(2026, 8, 1, 16),
  isRead: true,
  registrationEnabled: true,
  registrationCapacity: 40,
  registrationSummary: const EventRegistrationSummary(
    enabled: true,
    capacity: 40,
    registeredCount: 40,
    remainingCount: 0,
  ),
);

const _linkPost = LifePost(
  id: 'event-1',
  type: LifePostType.announcement,
  title: 'Picnic sign-up',
  body: 'Sign up on the church website.',
  meta: '',
  iconName: 'event',
  isRead: true,
  ctaLabel: 'Sign up online',
  ctaUrl: 'https://church.example/picnic',
);

class _UnavailableLinkService extends ExternalLinkService {
  const _UnavailableLinkService();

  @override
  Future<bool> openExternalUrl(String? url) async => false;
}

/// Registers the member for the event.
class _RegisteringRepository extends FakeLifeRepository {
  _RegisteringRepository(LifePost post) : super(posts: [post]);

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async => lifeEventPost(myStatus: EventRegistrationStatus.confirmed);
}

/// Returns [first] for the first detail read and [reloaded] for every later
/// one; registering fails with [writeError].
class _ReloadingRepository extends FakeLifeRepository {
  _ReloadingRepository({
    required this.first,
    required this.reloaded,
    required super.writeError,
  });

  final LifePost first;
  final LifePost? reloaded;
  int detailReads = 0;

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    detailReads += 1;
    return detailReads == 1 ? first : reloaded;
  }
}
