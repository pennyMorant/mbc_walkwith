import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/life/application/my_event_registrations_provider.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/data/my_event_registrations_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/my_event_registrations_page.dart';
import 'package:mbc_walkwith/shared/widgets/life_member_sign_in_card.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// My event registrations shows the backend's list of the member's own
/// registrations as it comes: a guest is asked to sign in, a failure offers
/// a retry, and nothing of a previous member's list shows after a switch.
void main() {
  late _Registrations registrations;

  setUp(() => registrations = _Registrations());

  Future<void> pumpPage(WidgetTester tester, Override session) async {
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          session,
          myEventRegistrationsRepositoryProvider.overrideWithValue(
            registrations,
          ),
          lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
        ],
        home: const MyEventRegistrationsPage(),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('a member sees their registrations in the backend\'s order', (
    tester,
  ) async {
    registrations.answers['member-token'] = [
      _registered('event-2', 'Choir night'),
      _registered('event-1', 'Church picnic'),
    ];

    await pumpPage(tester, memberSessionOverride(lifeTestMember));

    expect(registrations.sent, ['member-token']);
    final choir = tester.getTopLeft(find.text('Choir night'));
    final picnic = tester.getTopLeft(find.text('Church picnic'));
    expect(choir.dy, lessThan(picnic.dy));
    expect(find.text('Retry'), findsNothing);
  });

  testWidgets('a member without registrations is told so', (tester) async {
    registrations.answers['member-token'] = [];

    await pumpPage(tester, memberSessionOverride(lifeTestMember));

    expect(
      find.text('Your event registrations will appear here.'),
      findsOneWidget,
    );
  });

  testWidgets('a guest is asked to sign in and nothing is loaded', (
    tester,
  ) async {
    await pumpPage(tester, memberSessionOverride(null));

    expect(find.byType(LifeMemberSignInCard), findsOneWidget);
    expect(registrations.sent, isEmpty);
  });

  testWidgets('without an answer the page offers a retry, not "no '
      'registrations"', (tester) async {
    registrations.failure = _noAnswer;

    await pumpPage(tester, memberSessionOverride(lifeTestMember));
    expect(
      find.text('Your event registrations will appear here.'),
      findsNothing,
    );
    expect(find.text('Retry'), findsOneWidget);

    registrations.failure = null;
    registrations.answers['member-token'] = [
      _registered('event-1', 'Church picnic'),
    ];
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(registrations.sent, ['member-token', 'member-token']);
    expect(find.text('Church picnic'), findsOneWidget);
  });

  testWidgets('a reload that gets no answer keeps the member\'s list', (
    tester,
  ) async {
    registrations.answers['member-token'] = [
      _registered('event-1', 'Church picnic'),
    ];
    await pumpPage(tester, memberSessionOverride(lifeTestMember));

    registrations.failure = _noAnswer;
    ProviderScope.containerOf(
      tester.element(find.byType(MyEventRegistrationsPage)),
    ).invalidate(myEventRegistrationsProvider);
    await tester.pumpAndSettle();

    expect(registrations.sent, ['member-token', 'member-token']);
    expect(find.text('Church picnic'), findsOneWidget);
    expect(find.text('Retry'), findsNothing);
  });

  testWidgets('another member signing in never sees the previous member\'s '
      'registrations', (tester) async {
    final restore = Completer<MemberSession?>()..complete(lifeTestMember);
    registrations.answers['member-token'] = [
      _registered('event-1', 'Church picnic'),
    ];
    final otherAnswer = Completer<List<LifePost>>();
    registrations.pending['other-token'] = otherAnswer;

    await pumpPage(
      tester,
      memberSessionProvider.overrideWith(
        () => ControlledMemberSessionNotifier(restore.future),
      ),
    );
    expect(find.text('Church picnic'), findsOneWidget);

    final container = ProviderScope.containerOf(
      tester.element(find.byType(MyEventRegistrationsPage)),
    );
    (container.read(
      memberSessionProvider.notifier,
    ) as ControlledMemberSessionNotifier).adopt(_otherMember);
    await tester.pump();
    await tester.pump();

    expect(registrations.sent, ['member-token', 'other-token']);
    expect(find.text('Church picnic'), findsNothing);

    otherAnswer.complete([_registered('event-3', 'Choir night')]);
    await tester.pumpAndSettle();
    expect(find.text('Choir night'), findsOneWidget);
    expect(find.text('Church picnic'), findsNothing);
  });
}

final _noAnswer = apiErrorFromDioException(
  DioException.connectionError(
    requestOptions: RequestOptions(path: '/v1/me/event-registrations'),
    reason: 'Failed host lookup',
  ),
);

LifePost _registered(String id, String title) => LifePost(
  id: id,
  type: LifePostType.event,
  title: title,
  body: 'Bring a friend.',
  meta: '',
  iconName: 'event',
  startsAt: DateTime.utc(2031, 1, 1, 18),
  isRead: true,
  registrationEnabled: true,
  registrationCapacity: 40,
  registrationSummary: const EventRegistrationSummary(
    enabled: true,
    capacity: 40,
    registeredCount: 1,
    remainingCount: 39,
    myRegistrationStatus: EventRegistrationStatus.confirmed,
    myPartySize: 1,
  ),
);

final _otherMember = MemberSession(
  accessToken: 'other-token',
  member: MemberProfile(
    id: 'member-2',
    email: 'other@example.com',
    displayName: 'Other Member',
    roles: const [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

/// The backend's list per access token: an answer, one still pending, or
/// [failure] for every request while it is set.
class _Registrations extends MyEventRegistrationsRepository {
  final answers = <String, List<LifePost>>{};
  final pending = <String, Completer<List<LifePost>>>{};
  final sent = <String>[];
  Object? failure;

  @override
  Future<List<LifePost>> getMyEventRegistrations(MemberSession session) async {
    sent.add(session.accessToken);
    final error = failure;
    if (error != null) throw error;
    return pending[session.accessToken]?.future ??
        answers[session.accessToken]!;
  }
}
