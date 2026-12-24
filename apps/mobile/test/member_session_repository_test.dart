import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';

import 'member_session_repository_fakes.dart';

void main() {
  test('restores debug member session when debug bypass is enabled', () async {
    final sessionStore = FakeSessionStore();
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: debugConfig),
      sessionStore: sessionStore,
    );

    final session = (await repository.restoreSession()).session;

    expect(session, isNotNull);
    expect(session?.accessToken, 'debug-token');
    expect(session?.member.email, 'debug.member@mbc.local');
    expect(session?.member.fellowshipGroupId, 'friday-fellowship');
  });

  test(
    'stored member session remains disabled when debug bypass is off',
    () async {
      final sessionStore = FakeSessionStore();
      final repository = MemberSessionRepository(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(config: normalConfig),
        sessionStore: sessionStore,
      );

      final session = (await repository.restoreSession()).session;

      expect(session, isNull);
    },
  );

  test('persists access token through the session store boundary', () async {
    final sessionStore = FakeSessionStore();
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig),
      sessionStore: sessionStore,
    );
    const session = MemberSession(
      accessToken: 'member-token',
      member: MemberProfile(
        id: 'member-1',
        email: 'member@example.com',
        displayName: 'Member',
        roles: ['member'],
        appLocale: 'en',
        fellowshipGroupId: null,
        notificationSettings: MemberNotificationSettings.defaults,
      ),
    );

    await repository.persistSession(session);

    expect(sessionStore.accessToken, 'member-token');
    expect(sessionStore.memberProfileJson, contains('member@example.com'));
  });

  test('clears the local session after a password reset', () async {
    final sessionStore = FakeSessionStore()
      ..accessToken = 'member-token'
      ..memberProfileJson = jsonEncode(memberJson);
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig),
      sessionStore: sessionStore,
    );

    await repository.clearLocalSession();

    expect(sessionStore.accessToken, isNull);
    expect(sessionStore.memberProfileJson, isNull);
  });

  test('restores a cached session without asking the backend', () async {
    final sessionStore = FakeSessionStore()
      ..accessToken = 'member-token'
      ..memberProfileJson = jsonEncode(memberJson);
    final dio = MemberSessionDio.success();
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig, dio: dio.instance),
      sessionStore: sessionStore,
    );

    final restored = await repository.restoreSession();

    expect(restored.session?.member.email, 'member@example.com');
    expect(restored.verified, isFalse);
    expect(dio.requestCount, 0);
  });

  test(
    'clears a cached session when the backend rejects authentication',
    () async {
      final sessionStore = FakeSessionStore()
        ..accessToken = 'expired-token'
        ..memberProfileJson = jsonEncode(memberJson);
      final dio = MemberSessionDio.error(
        statusCode: 401,
        code: 'member_session_invalid',
        category: 'authentication_required',
      );
      final repository = MemberSessionRepository(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(config: normalConfig, dio: dio.instance),
        sessionStore: sessionStore,
      );

      final session = await repository.verifySession(
        'expired-token',
        cached: cachedSession('expired-token'),
      );

      expect(session, isNull);
      expect(sessionStore.accessToken, isNull);
      expect(sessionStore.memberProfileJson, isNull);
    },
  );

  test('keeps the cached session when the backend cannot be reached', () async {
    final sessionStore = FakeSessionStore()
      ..accessToken = 'member-token'
      ..memberProfileJson = jsonEncode(memberJson);
    final dio = MemberSessionDio.error(
      statusCode: 503,
      code: 'service_unavailable',
      category: 'external_dependency_failed',
    );
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig, dio: dio.instance),
      sessionStore: sessionStore,
    );
    final cached = cachedSession('member-token');

    final session = await repository.verifySession(
      'member-token',
      cached: cached,
    );

    expect(session, same(cached));
    expect(sessionStore.accessToken, 'member-token');
  });

  test('an unchanged canonical profile returns the cached session', () async {
    final sessionStore = FakeSessionStore()..accessToken = 'member-token';
    final dio = MemberSessionDio.success();
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig, dio: dio.instance),
      sessionStore: sessionStore,
    );
    final cached = cachedSession('member-token');

    expect(
      await repository.verifySession('member-token', cached: cached),
      same(cached),
    );
  });

  test('startup shows the cached member before the session check', () async {
    final gate = Completer<void>();
    final (container, sessionStore) = startupContainer(
      MemberSessionDio.success(
        member: {...memberJson, 'displayName': 'Renamed Member'},
      )..gate = gate,
    );
    addTearDown(container.dispose);

    final session = await container.read(memberSessionProvider.future);
    expect(session?.member.displayName, 'Member');

    gate.complete();
    await waitUntil(
      () =>
          container.read(memberSessionProvider).value?.member.displayName ==
          'Renamed Member',
    );
    expect(sessionStore.memberProfileJson, contains('Renamed Member'));
  });

  test('a malformed session check keeps the member and is reported', () async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final (container, sessionStore) = startupContainer(
      MemberSessionDio.success(member: {...memberJson, 'id': 42}),
      reporter: reporter,
    );
    addTearDown(container.dispose);

    expect(await container.read(memberSessionProvider.future), isNotNull);
    await waitUntil(() => reporter.recentReports.isNotEmpty);

    expect(
      reporter.recentReports.single.context,
      'verifying the restored member session',
    );
    expect(container.read(memberSessionProvider).value?.member.id, 'member-1');
    expect(sessionStore.accessToken, 'member-token');
  });

  test('a session the backend ended signs out after startup', () async {
    final gate = Completer<void>();
    final (container, sessionStore) = startupContainer(
      MemberSessionDio.error(
        statusCode: 401,
        code: 'member_session_invalid',
        category: 'authentication_required',
      )..gate = gate,
    );
    addTearDown(container.dispose);

    expect(await container.read(memberSessionProvider.future), isNotNull);

    gate.complete();
    await waitUntil(
      () => switch (container.read(memberSessionProvider)) {
        AsyncData(value: null) => true,
        _ => false,
      },
    );
    expect(sessionStore.accessToken, isNull);
  });

  for (final (name, dio) in [
    (
      'a 401 portal page',
      () =>
          MemberSessionDio.answer(statusCode: 401, body: '<html>Wi-Fi</html>'),
    ),
    (
      'a 403 firewall page',
      () =>
          MemberSessionDio.answer(statusCode: 403, body: '<html>Denied</html>'),
    ),
    (
      'a 403 gateway JSON body',
      () => MemberSessionDio.answer(
        statusCode: 403,
        body: const {'message': 'Forbidden'},
      ),
    ),
  ]) {
    test('$name answering the session check keeps the member', () async {
      final sessionDio = dio();
      final (container, sessionStore) = startupContainer(sessionDio);
      addTearDown(container.dispose);

      expect(await container.read(memberSessionProvider.future), isNotNull);
      await waitUntil(() => sessionDio.requestCount == 1);
      await Future<void>.delayed(const Duration(milliseconds: 10));

      expect(container.read(memberSessionProvider).value, isNotNull);
      expect(sessionStore.accessToken, 'member-token');
      expect(sessionStore.memberProfileJson, isNotNull);
    });
  }

  test('a session check without a member is a FormatException', () async {
    final sessionStore = FakeSessionStore()..accessToken = 'member-token';
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(
        config: normalConfig,
        dio: MemberSessionDio.answer(
          statusCode: 200,
          body: const {'data': <String, Object?>{}},
        ).instance,
      ),
      sessionStore: sessionStore,
    );

    await expectLater(
      repository.verifySession('member-token'),
      throwsFormatException,
    );
    expect(sessionStore.accessToken, 'member-token');
  });

  test(
    'loads the canonical profile when only a secured token exists',
    () async {
      final sessionStore = FakeSessionStore()..accessToken = 'member-token';
      final dio = MemberSessionDio.success();
      final repository = MemberSessionRepository(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(config: normalConfig, dio: dio.instance),
        sessionStore: sessionStore,
      );

      final session = (await repository.restoreSession()).session;

      expect(session?.member.id, 'member-1');
      expect(sessionStore.memberProfileJson, contains('member@example.com'));
    },
  );

  test('exchanges a Firebase token for the canonical member session', () async {
    final sessionStore = FakeSessionStore();
    final dio = MemberSessionDio.firebaseSession();
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig, dio: dio.instance),
      sessionStore: sessionStore,
    );

    final result = await repository.signInWithFirebase(
      idToken: 'firebase-id-token',
    );

    expect(result.status, 'signed_in');
    expect(result.session?.member.id, 'member-1');
    expect(sessionStore.accessToken, 'backend-member-token');
    expect(dio.lastPath, '/member/auth/firebase');
    expect(dio.lastData, {'idToken': 'firebase-id-token'});
  });
}
