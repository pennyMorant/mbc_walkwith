import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// The registration form on a Life post's detail: what it shows and sends
/// after the member's actions, refusals and reloads (a successful action
/// shows what it saved, also while the post reloads; a refusal or reload
/// keeps what the member has not saved; a party size the event no longer
/// takes is never sent), and what the page says about each outcome.
void main() {
  late LocalAppErrorReporter reporter;
  setUp(() => reporter = LocalAppErrorReporter(logToConsole: false));

  Future<void> pumpDetail(
    WidgetTester tester,
    LifeRepository repository, {
    ValueNotifier<bool>? pageOpen,
  }) async {
    await tester.pumpWidget(
      lifeTestApp(
        overrides: <Override>[
          appErrorReporterProvider.overrideWithValue(reporter),
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(repository),
        ],
        home: ValueListenableBuilder(
          valueListenable: pageOpen ?? ValueNotifier(true),
          builder: (context, open, _) => open
              ? const LifePostDetailPage(postId: 'event-1')
              : const SizedBox(),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> tapAction(WidgetTester tester, String label) async {
    await tester.ensureVisible(find.text(label));
    await tester.tap(find.text(label));
    await tester.pumpAndSettle();
  }

  bool canTap(WidgetTester tester, String label) =>
      tester
          .widgetList<AppButton>(find.byType(AppButton))
          .singleWhere((button) => button.label == label)
          .onPressed !=
      null;

  String noteText(WidgetTester tester) =>
      tester.widget<TextField>(find.byType(TextField)).controller!.text;

  Future<void> choosePartySize(WidgetTester tester, String label) async {
    await tester.tap(find.byType(DropdownButtonFormField<int>));
    await tester.pumpAndSettle();
    await tester.tap(find.text(label).last);
    await tester.pumpAndSettle();
  }

  /// The backend now holds [post]; the open detail reads it again.
  Future<void> refreshTo(
    WidgetTester tester,
    _RegistrationRepository repository,
    LifePost? post,
  ) async {
    repository._post = post;
    ProviderScope.containerOf(tester.element(find.byType(LifePostDetailPage)))
        .invalidate(lifePostByIdProvider('event-1'));
    await tester.pumpAndSettle();
  }

  testWidgets('saving an unchanged registration keeps its note', (
    tester,
  ) async {
    final repository = _RegistrationRepository(
      _event(partySize: 2, note: 'Vegetarian meal'),
    );
    await pumpDetail(tester, repository);
    expect(noteText(tester), 'Vegetarian meal');

    await tapAction(tester, 'Save changes');
    await tapAction(tester, 'Save changes');

    expect(repository.sent, [
      (partySize: 2, note: 'Vegetarian meal'),
      (partySize: 2, note: 'Vegetarian meal'),
    ]);
    expect(noteText(tester), 'Vegetarian meal');
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('the form shows the saved note after registering and empties '
      'after cancelling', (tester) async {
    final repository = _RegistrationRepository(_event());
    await pumpDetail(tester, repository);

    await tester.enterText(find.byType(TextField), '  Vegetarian meal  ');
    await tapAction(tester, 'Register');
    expect(repository.sent, [(partySize: 1, note: '  Vegetarian meal  ')]);
    expect(noteText(tester), 'Vegetarian meal');

    await tapAction(tester, 'Cancel registration');
    expect(noteText(tester), isEmpty);
    expect(reporter.recentReports, isEmpty);
  });

  for (final (name, event) in [
    (
      'an overbooked event',
      _event(partySize: 3, note: 'Vegetarian meal', capacity: 10, others: 9),
    ),
    (
      'an event whose maximum was lowered',
      _event(partySize: 3, note: 'Vegetarian meal', maxPartySize: 2),
    ),
  ]) {
    testWidgets('$name never shrinks the member\'s party for them', (
      tester,
    ) async {
      final repository = _RegistrationRepository(event);
      await pumpDetail(tester, repository);

      expect(
        find.textContaining('Your registration is for 3 people'),
        findsOneWidget,
      );
      await tapAction(tester, 'Save changes');
      expect(repository.sent, isEmpty);

      await choosePartySize(tester, '1 person');
      expect(
        find.textContaining('Your registration is for 3 people'),
        findsNothing,
      );
      await tapAction(tester, 'Save changes');

      expect(repository.sent, [(partySize: 1, note: 'Vegetarian meal')]);
      expect(reporter.recentReports, isEmpty);
    });
  }

  for (final (action, before) in [
    ('Register', _event()),
    ('Save changes', _event(partySize: 2, note: 'Vegetarian meal')),
  ]) {
    testWidgets('after $action the form keeps what was saved while the post '
        'reloads, so a tap meanwhile does not send the old registration', (
      tester,
    ) async {
      final repository = _RegistrationRepository(before);
      await pumpDetail(tester, repository);
      await choosePartySize(tester, '3 people');
      await tester.enterText(find.byType(TextField), 'Arriving late');

      // The read after the action waits; the page keeps the old copy.
      final read = repository.pendingRead = Completer<void>();
      await tapAction(tester, action);
      expect(noteText(tester), 'Arriving late');
      expect(find.text('3 people'), findsOneWidget);
      await tapAction(tester, action);
      expect(repository.sent.last, (partySize: 3, note: 'Arriving late'));

      read.complete();
      await tester.pumpAndSettle();
      expect(noteText(tester), 'Arriving late');
      expect(find.text('3 people'), findsOneWidget);
      expect(find.text('Cancel registration'), findsOneWidget);
      expect(reporter.recentReports, isEmpty);
    });
  }

  testWidgets('a reload leaves the cursor where the member put it in an '
      'untouched note', (tester) async {
    final repository = _RegistrationRepository(
      _event(partySize: 2, note: 'Vegetarian meal'),
    );
    await pumpDetail(tester, repository);
    final note = tester.widget<TextField>(find.byType(TextField)).controller!;
    note.selection = const TextSelection.collapsed(offset: 4);

    // The same registration again (as after a read receipt), then a party
    // size changed elsewhere with the same note.
    await refreshTo(
      tester,
      repository,
      _event(partySize: 2, note: 'Vegetarian meal'),
    );
    expect(note.selection, const TextSelection.collapsed(offset: 4));
    await refreshTo(
      tester,
      repository,
      _event(partySize: 3, note: 'Vegetarian meal'),
    );
    expect(find.text('3 people'), findsOneWidget);
    expect(note.selection, const TextSelection.collapsed(offset: 4));
  });

  testWidgets('an unsaved pick the event no longer takes is dropped, not '
      'replaced by the saved party', (tester) async {
    final repository = _RegistrationRepository(
      _event(partySize: 1, note: 'Vegetarian meal'),
    );
    await pumpDetail(tester, repository);
    await choosePartySize(tester, '4 people');

    await refreshTo(
      tester,
      repository,
      _event(partySize: 1, note: 'Vegetarian meal', maxPartySize: 2),
    );
    expect(find.textContaining('Your registration is for'), findsNothing);
    expect(find.text('Choose a smaller party size.'), findsOneWidget);
    expect(canTap(tester, 'Save changes'), isFalse);

    await choosePartySize(tester, '2 people');
    await tapAction(tester, 'Save changes');
    expect(repository.sent, [(partySize: 2, note: 'Vegetarian meal')]);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a new registration\'s pick that the event no longer takes is '
      'never sent as another party', (tester) async {
    final repository = _RegistrationRepository(_event(capacity: 10, others: 5));
    await pumpDetail(tester, repository);
    await choosePartySize(tester, '3 people');

    // Others took spots first: the backend refuses 3, and 2 are left.
    repository.refusal = (
      error: _capacityFull,
      post: _event(capacity: 10, others: 8),
    );
    await tapAction(tester, 'Register');
    expect(repository.sent, [(partySize: 3, note: '')]);
    expect(find.text('Choose a smaller party size.'), findsOneWidget);
    expect(canTap(tester, 'Register'), isFalse);
    await tapAction(tester, 'Register');
    expect(repository.sent, [(partySize: 3, note: '')]);

    await choosePartySize(tester, '2 people');
    expect(find.text('Choose a smaller party size.'), findsNothing);
    await tapAction(tester, 'Register');
    expect(repository.sent, [
      (partySize: 3, note: ''),
      (partySize: 2, note: ''),
    ]);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a party over the limit can be saved again once it fits', (
    tester,
  ) async {
    final repository = _RegistrationRepository(
      _event(partySize: 3, note: 'Vegetarian meal', capacity: 10, others: 9),
    );
    await pumpDetail(tester, repository);
    expect(
      find.textContaining('Your registration is for 3 people'),
      findsOneWidget,
    );

    // Someone else cancelled: the member's 3 fit again.
    await refreshTo(
      tester,
      repository,
      _event(partySize: 3, note: 'Vegetarian meal', capacity: 10, others: 7),
    );
    expect(find.textContaining('Your registration is for'), findsNothing);
    await tapAction(tester, 'Save changes');

    expect(repository.sent, [(partySize: 3, note: 'Vegetarian meal')]);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a new registration can be sent once a full event has room '
      'again', (tester) async {
    final repository = _RegistrationRepository(_event(capacity: 10, others: 9));
    await pumpDetail(tester, repository);

    await refreshTo(tester, repository, _event(capacity: 10, others: 10));
    await refreshTo(tester, repository, _event(capacity: 10, others: 9));
    await tapAction(tester, 'Register');

    expect(repository.sent, [(partySize: 1, note: '')]);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a note too long for the backend sends nothing and says so', (
    tester,
  ) async {
    final repository = _RegistrationRepository(_event());
    await pumpDetail(tester, repository);

    // 260 characters fit the field's counter, but zod counts each 🙏 as two
    // UTF-16 code units: 520, more than the 500 the backend accepts.
    await tester.enterText(find.byType(TextField), '🙏' * 260);
    await tapAction(tester, 'Register');

    expect(repository.sent, isEmpty);
    expect(
      find.text(AppLocalizationsEn().textTooLongError(500)),
      findsOneWidget,
    );
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a repeat registration the backend refused keeps what the '
      'member entered, so Save changes sends it', (tester) async {
    final repository = _RegistrationRepository(_event());
    await pumpDetail(tester, repository);
    await choosePartySize(tester, '2 people');
    await tester.enterText(find.byType(TextField), 'Vegetarian meal');

    // Registered from another device meanwhile, with another note.
    repository.refusal = (
      error: _alreadyRegistered,
      post: _event(partySize: 1, note: 'Arriving late'),
    );
    await tapAction(tester, 'Register');

    expect(noteText(tester), 'Vegetarian meal');
    expect(find.text('2 people'), findsOneWidget);
    expect(
      find.text(AppLocalizationsEn().eventRegistrationAlreadyRegistered),
      findsOneWidget,
    );
    await tapAction(tester, 'Save changes');
    expect(repository.sent, [
      (partySize: 2, note: 'Vegetarian meal'),
      (partySize: 2, note: 'Vegetarian meal'),
    ]);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a repeat registration refused once checked in does not point '
      'to Save changes', (tester) async {
    final repository = _RegistrationRepository(_event());
    await pumpDetail(tester, repository);
    await tester.enterText(find.byType(TextField), 'Vegetarian meal');

    repository.refusal = (
      error: _alreadyRegistered,
      post: _event(partySize: 1, note: 'Arriving late', checkedIn: true),
    );
    await tapAction(tester, 'Register');

    expect(
      find.text(
        AppLocalizationsEn().eventRegistrationAlreadyRegisteredUnchanged,
      ),
      findsOneWidget,
    );
    // Save changes is off for a checked-in registration; the copy does not
    // send the member to it.
    expect(canTap(tester, 'Save changes'), isFalse);
    expect(find.textContaining('tap Save changes'), findsNothing);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a registration whose answer the App cannot read says it is '
      'unconfirmed next to the reloaded registration, not that it failed', (
    tester,
  ) async {
    final repository = _RegistrationRepository(_event());
    await pumpDetail(tester, repository);

    // The backend committed the registration, but its answer broke the
    // contract: the reload shows the member registered.
    repository.refusal = (
      error: const FormatException('Life post response must be an object.'),
      post: _event(partySize: 1, note: ''),
    );
    await tapAction(tester, 'Register');

    final l10n = AppLocalizationsEn();
    expect(find.text(l10n.eventRegistrationUnconfirmed), findsOneWidget);
    expect(find.text(l10n.eventRegistrationFailed), findsNothing);
    expect(find.text('Cancel registration'), findsOneWidget);
    // A contract defect is still reported, once.
    expect(reporter.recentReports, hasLength(1));
  });

  testWidgets('an event removed since it loaded says it is no longer '
      'available and offers back, not a retry that cannot work', (
    tester,
  ) async {
    final repository = _RegistrationRepository(_event());
    await pumpDetail(tester, repository);

    // The refusal reloads the detail, which the backend now answers with a
    // 404: the repository's null.
    repository.refusal = (error: _eventNotFound, post: null);
    await tapAction(tester, 'Register');

    expect(find.text('This post is no longer available'), findsOneWidget);
    expect(find.text('Back'), findsOneWidget);
    expect(find.text('Retry'), findsNothing);
    expect(find.text('This content could not be loaded'), findsNothing);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a registration that succeeds after the page closed reports '
      'nothing', (tester) async {
    final repository = _RegistrationRepository(_event());
    final pending = repository.pending = Completer<void>();
    final pageOpen = ValueNotifier(true);
    await pumpDetail(tester, repository, pageOpen: pageOpen);

    await tester.ensureVisible(find.text('Register'));
    await tester.tap(find.text('Register'));
    await tester.pump();
    pageOpen.value = false;
    await tester.pump();
    pending.complete();
    await tester.pumpAndSettle();

    expect(repository.sent, hasLength(1));
    expect(reporter.recentReports, isEmpty);
    expect(tester.takeException(), isNull);
  });
}

const _capacityFull = ApiError(
  message: 'Event registration is full.',
  statusCode: 409,
  code: 'event_capacity_full',
  category: ApiErrorCategory.stateConflict,
  retryable: false,
  nextAction: 'refresh',
);

const _alreadyRegistered = ApiError(
  message:
      'You are already registered for this event. Change the registration '
      'to update the party size or note.',
  statusCode: 409,
  code: 'registration_already_exists',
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

/// An event with room for [capacity], where [others] are already registered
/// besides the member's party of [partySize].
LifePost _event({
  int? partySize,
  String? note,
  int capacity = 40,
  int others = 0,
  int maxPartySize = 4,
  bool checkedIn = false,
}) {
  final registered = partySize != null;
  final registeredCount = others + (partySize ?? 0);
  return LifePost(
    id: 'event-1',
    type: LifePostType.event,
    title: 'Church picnic',
    body: 'Bring a friend.',
    meta: '',
    iconName: 'event',
    startsAt: DateTime.utc(2027, 8, 1, 16),
    isRead: true,
    registrationEnabled: true,
    registrationCapacity: capacity,
    registrationMaxPartySize: maxPartySize,
    registrationSummary: EventRegistrationSummary(
      enabled: true,
      capacity: capacity,
      registeredCount: registeredCount,
      remainingCount: (capacity - registeredCount).clamp(0, capacity),
      myRegistrationStatus: !registered
          ? null
          : checkedIn
          ? EventRegistrationStatus.checkedIn
          : EventRegistrationStatus.confirmed,
      myPartySize: partySize,
      myNote: note,
    ),
  );
}

/// Holds one event registration the way the backend does: it trims the note
/// and answers every action and read with the registration it now holds.
class _RegistrationRepository extends FakeLifeRepository {
  _RegistrationRepository(this._post);

  /// What the backend holds; null once the event is gone.
  LifePost? _post;
  final sent = <({int partySize, String? note})>[];

  /// When set, actions answer once it completes.
  Completer<void>? pending;

  /// When set, reads answer once it completes.
  Completer<void>? pendingRead;

  /// When set, the next save fails with its error, and the backend then
  /// holds its post.
  ({Object error, LifePost? post})? refusal;

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    await pendingRead?.future;
    return _post;
  }

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) => _save(partySize, note);

  @override
  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) => _save(partySize, note);

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) async {
    await pending?.future;
    return _post = _event();
  }

  Future<LifePost> _save(int partySize, String? note) async {
    sent.add((partySize: partySize, note: note));
    await pending?.future;
    if (refusal case final refused?) {
      refusal = null;
      _post = refused.post;
      throw refused.error;
    }
    return _post = _event(partySize: partySize, note: note?.trim() ?? '');
  }
}
