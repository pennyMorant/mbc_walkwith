import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/life/application/life_post_actions.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/event_check_in_error_message.dart';
import 'package:mbc_walkwith/features/life/presentation/event_registration_error_message.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('read intent invalidates every visible Life post projection', (
    tester,
  ) async {
    final repository = _ProjectionRepository();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          lifeRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(_session),
        ],
        child: const MaterialApp(home: _ProjectionHarness()),
      ),
    );
    await tester.pumpAndSettle();

    final listCallsBeforeRead = repository.listCalls;
    final latestCallsBeforeRead = repository.latestCalls;
    final detailCallsBeforeRead = repository.detailCalls;

    await tester.tap(find.text('Mark read'));
    await tester.pumpAndSettle();

    expect(repository.markReadCalls, 1);
    expect(repository.listCalls, listCallsBeforeRead + 2);
    expect(repository.latestCalls, latestCallsBeforeRead + 1);
    expect(repository.detailCalls, detailCallsBeforeRead + 1);
  });

  testWidgets('registration finishing after the page closed still refreshes', (
    tester,
  ) async {
    final repository = _ProjectionRepository();
    final registration = Completer<LifePost>();
    repository.pendingRegistration = registration;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          lifeRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(_session),
        ],
        child: const MaterialApp(home: _RegistrationHarness()),
      ),
    );
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Register'));
    await tester.pump();
    expect(repository.registerCalls, 1);

    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    expect(find.text('Register'), findsNothing);
    final listCallsBeforeResult = repository.listCalls;

    registration.complete(_post);
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(repository.listCalls, listCallsBeforeResult + 1);
  });

  /// How many times the open post detail and an open list load again after
  /// [change] fails with [error].
  Future<({int detail, int lists})> reloadsAfter(
    Object error,
    Future<LifePost> Function(LifePostActions actions) change,
  ) async {
    final repository = _ProjectionRepository()..changeError = error;
    final container = ProviderContainer(
      overrides: [
        lifeRepositoryProvider.overrideWithValue(repository),
        memberSessionOverride(_session),
      ],
    );
    addTearDown(container.dispose);
    container.listen(lifePostByIdProvider(_post.id), (_, _) {});
    container.listen(lifePostListProvider(_listRequest), (_, _) {});
    await container.read(lifePostByIdProvider(_post.id).future);
    await container.read(lifePostListProvider(_listRequest).future);
    final detailCallsBefore = repository.detailCalls;
    final listCallsBefore = repository.listCalls;

    await expectLater(
      change(container.read(lifePostActionsProvider)),
      throwsA(same(error)),
    );
    await container.read(lifePostByIdProvider(_post.id).future);
    await container.read(lifePostListProvider(_listRequest).future);
    return (
      detail: repository.detailCalls - detailCallsBefore,
      lists: repository.listCalls - listCallsBefore,
    );
  }

  test('a party size over a maximum changed since loading refreshes the '
      'post', () async {
    // The maximum the backend checked is the post's, which the detail may
    // show from before an admin lowered it, so it asks the member to reload
    // (`event_registration_errors.ts`); the App follows its nextAction.
    const partySizeInvalid = ApiError(
      message: 'Party size exceeds the event limit.',
      statusCode: 400,
      code: 'event_party_size_invalid',
      category: ApiErrorCategory.validationError,
      nextAction: 'refresh',
    );
    expect(
      await reloadsAfter(
        partySizeInvalid,
        (actions) => actions.updateEventRegistration(_post.id, partySize: 3),
      ),
      (detail: 1, lists: 1),
    );
  });

  // The request may have reached the backend and changed the registration;
  // the member sees whether it did before sending it again. My
  // registrations has no offline copy, so lists wait for an answer.
  for (final (name, change)
      in <(String, Future<LifePost> Function(LifePostActions))>[
        (
          'registering',
          (actions) => actions.registerForEvent(_post.id, partySize: 2),
        ),
        (
          'a registration change',
          (actions) => actions.updateEventRegistration(_post.id, partySize: 2),
        ),
        ('cancelling', (actions) => actions.cancelEventRegistration(_post.id)),
      ]) {
    test('$name that got no answer refreshes only the post', () async {
      final noAnswer = apiErrorFromDioException(
        DioException.connectionError(
          requestOptions: RequestOptions(path: '/v1/member/life/posts'),
          reason: 'Connection closed before full header was received',
        ),
      );
      expect(noAnswer.code, ApiError.networkRequestFailedCode);
      expect(await reloadsAfter(noAnswer, change), (detail: 1, lists: 0));
    });
  }

  // The backend may have committed the change, but its answer could not be
  // read: the post reloads so the member sees whether it took effect, and
  // the message says the change is unconfirmed, not that it failed. The scan
  // does not say which event it was for, so every open detail reloads.
  final l10n = AppLocalizationsEn();
  for (final (name, change, message, unconfirmed)
      in <
        (
          String,
          Future<LifePost> Function(LifePostActions),
          String Function(Object),
          String,
        )
      >[
        (
          'a registration',
          (actions) => actions.registerForEvent(_post.id, partySize: 2),
          (error) => eventRegistrationErrorMessage(l10n, error),
          l10n.eventRegistrationUnconfirmed,
        ),
        (
          'a QR check-in',
          (actions) => actions.checkInWithCode('CODE-1'),
          (error) => eventCheckInErrorMessage(l10n, error),
          l10n.eventCheckInUnconfirmed,
        ),
      ]) {
    test('$name whose answer the App cannot read reloads the post and is '
        'called unconfirmed', () async {
      const unreadable = FormatException(
        'Event check-in response must show the member checked in.',
      );
      expect(await reloadsAfter(unreadable, change), (detail: 1, lists: 0));
      expect(message(unreadable), unconfirmed);
    });
  }

  test('a refusal that changed nothing does not reload the post', () async {
    const requestInvalid = ApiError(
      message: 'Request validation failed.',
      statusCode: 400,
      code: 'validation_failed',
      category: ApiErrorCategory.validationError,
      nextAction: 'review_request',
    );
    expect(
      await reloadsAfter(
        requestInvalid,
        (actions) => actions.registerForEvent(_post.id, partySize: 2),
      ),
      (detail: 0, lists: 0),
    );
  });
}

class _RegistrationHarness extends ConsumerWidget {
  const _RegistrationHarness();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(lifePostListProvider(const LifePostListRequest()));
    return Scaffold(
      body: Center(
        child: FilledButton(
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (_) => const _RegistrationPage()),
          ),
          child: const Text('Open'),
        ),
      ),
    );
  }
}

class _RegistrationPage extends ConsumerStatefulWidget {
  const _RegistrationPage();

  @override
  ConsumerState<_RegistrationPage> createState() => _RegistrationPageState();
}

class _RegistrationPageState extends ConsumerState<_RegistrationPage> {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Column(
        children: [
          FilledButton(
            onPressed: () => ref
                .read(lifePostActionsProvider)
                .registerForEvent(_post.id, partySize: 1),
            child: const Text('Register'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }
}

class _ProjectionHarness extends ConsumerWidget {
  const _ProjectionHarness();

  static const request = LifePostListRequest(limit: 1);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(lifePostListProvider(const LifePostListRequest()));
    ref.watch(lifePostListProvider(request));
    ref.watch(latestLifeBulletinProvider(request));
    ref.watch(lifePostByIdProvider(_post.id));
    return Scaffold(
      body: Center(
        child: FilledButton(
          onPressed: () => ref.read(lifePostActionsProvider).markRead(_post),
          child: const Text('Mark read'),
        ),
      ),
    );
  }
}

class _ProjectionRepository extends LifeRepository {
  int listCalls = 0;
  int latestCalls = 0;
  int detailCalls = 0;
  int markReadCalls = 0;
  int registerCalls = 0;
  Completer<LifePost>? pendingRegistration;

  /// When set, registering, changing, cancelling and QR check-in fail with
  /// it.
  Object? changeError;

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) async {
    listCalls += 1;
    return const [_post];
  }

  @override
  Future<LifePost?> getLatestBulletin({
    MemberSession? session,
    required LifePostListRequest request,
  }) async {
    latestCalls += 1;
    return _post;
  }

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    detailCalls += 1;
    return _post;
  }

  @override
  Future<LifePost> markLifePostRead(
    String postId,
    MemberSession session,
  ) async {
    markReadCalls += 1;
    return _post;
  }

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) {
    registerCalls += 1;
    final error = changeError;
    return error != null ? Future.error(error) : pendingRegistration!.future;
  }

  @override
  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async => throw changeError ?? UnimplementedError();

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) async => throw changeError ?? UnimplementedError();

  @override
  Future<LifePost> checkInEventRegistration(
    String postId,
    MemberSession session,
  ) => throw UnimplementedError();

  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) async => throw changeError ?? UnimplementedError();
}

const _listRequest = LifePostListRequest();

const _post = LifePost(
  id: 'weekly-bulletin',
  type: LifePostType.weeklyBulletin,
  title: 'Weekly bulletin',
  body: 'Body',
  meta: '',
  iconName: 'article',
);

const _session = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
