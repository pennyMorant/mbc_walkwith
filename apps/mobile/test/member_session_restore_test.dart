import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';

import 'member_session_repository_fakes.dart';

/// Restore failures, and responses that answer after the session changed.
void main() {
  test('a stored token without a profile fails restore while the backend '
      'cannot be reached', () async {
    final sessionStore = FakeSessionStore()..accessToken = 'member-token';
    final dio = MemberSessionDio.error(
      statusCode: 503,
      code: 'service_unavailable',
      category: 'external_dependency_failed',
    );
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig, dio: dio.instance),
      storage: MemberSessionStorage(sessionStore),
    );

    await expectLater(repository.restoreSession(), throwsA(isA<ApiError>()));
    expect(sessionStore.accessToken, 'member-token');
  });

  test(
    'an unreadable stored session fails restore, keeps the stored session and '
    'restores the member once storage can be read',
    () async {
      final sessionStore = UnreadableSessionStore()
        ..accessToken = 'member-token'
        ..memberProfileJson = jsonEncode(memberJson);
      final dio = MemberSessionDio.success();
      final apiClient = ApiClient(config: normalConfig, dio: dio.instance);
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final container = ProviderContainer(
        retry: (_, _) => null,
        overrides: [
          apiClientProvider.overrideWithValue(apiClient),
          appErrorReporterProvider.overrideWithValue(reporter),
          memberSessionRepositoryProvider.overrideWithValue(
            MemberSessionRepository(
              errorReporter: reporter,
              apiClient: apiClient,
              storage: MemberSessionStorage(sessionStore),
            ),
          ),
        ],
      );
      addTearDown(container.dispose);

      await expectLater(
        container.read(memberSessionProvider.future),
        throwsA(isA<StoredSessionUnreadable>()),
      );
      await expectLater(
        container.read(currentMemberProvider.future),
        throwsA(anything),
      );
      expect(sessionStore.accessToken, 'member-token');
      expect(sessionStore.memberProfileJson, isNotNull);
      expect(reporter.recentReports, hasLength(1));
      expect(
        reporter.recentReports.single.errorType,
        'StoredSessionUnreadable',
      );

      sessionStore.readable = true;
      container.invalidate(memberSessionProvider);
      await container.read(memberSessionProvider.future);

      final restored = await container.read(currentMemberProvider.future);
      expect(restored?.accessToken, 'member-token');
    },
  );

  test(
    'a restore that cannot reach the backend settles as an error at once, '
    'although the App retry policy retries such requests elsewhere',
    () async {
      final sessionStore = FakeSessionStore()..accessToken = 'member-token';
      final dio = MemberSessionDio.error(
        statusCode: 503,
        code: 'service_unavailable',
        category: 'external_dependency_failed',
      );
      final apiClient = ApiClient(config: normalConfig, dio: dio.instance);
      final container = ProviderContainer(
        retry: appProviderRetry,
        overrides: [
          apiClientProvider.overrideWithValue(apiClient),
          memberSessionRepositoryProvider.overrideWithValue(
            MemberSessionRepository(
              errorReporter: LocalAppErrorReporter(logToConsole: false),
              apiClient: apiClient,
              storage: MemberSessionStorage(sessionStore),
            ),
          ),
        ],
      );
      addTearDown(container.dispose);
      final states = <AsyncValue<MemberSession?>>[];
      container.listen(
        memberSessionProvider,
        (_, next) => states.add(next),
        fireImmediately: true,
      );

      await Future<void>.delayed(const Duration(seconds: 1));

      final session = container.read(memberSessionProvider);
      expect(session.hasError, isTrue);
      expect(session.isLoading, isFalse);
      expect(dio.requestCount, 1);
    },
  );

  group('a response that answers after a sign-out', () {
    test('does not store its verified session again', () async {
      final sessionStore = FakeSessionStore();
      final repository = MemberSessionRepository(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(
          config: normalConfig,
          // A changed profile, which verification would otherwise save.
          dio: MemberSessionDio.success(
            member: {...memberJson, 'displayName': 'Renamed'},
          ).instance,
        ),
        storage: MemberSessionStorage(sessionStore),
      );

      final session = await repository.verifySession(
        'member-token',
        cached: cachedSession('member-token'),
      );

      // Only the session owner stores the answer, when it adopts it.
      expect(session?.member.displayName, 'Renamed');
      expect(sessionStore.accessToken, isNull);
      expect(sessionStore.memberProfileJson, isNull);
    });

    test('does not store its updated profile again', () async {
      final sessionStore = FakeSessionStore();
      final repository = MemberSessionRepository(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(
          config: normalConfig,
          dio: MemberSessionDio.success().instance,
        ),
        storage: MemberSessionStorage(sessionStore),
      );

      await repository.updateProfile(cachedSession('member-token'), {
        MemberProfileField.displayName: 'Member',
      });

      expect(sessionStore.accessToken, isNull);
      expect(sessionStore.memberProfileJson, isNull);
    });

    test('ending an earlier token keeps the account signed in since', () async {
      final sessionStore = FakeSessionStore()
        ..accessToken = 'new-token'
        ..memberProfileJson = jsonEncode(memberJson);
      final repository = MemberSessionRepository(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(
          config: normalConfig,
          dio: MemberSessionDio.error(
            statusCode: 401,
            code: 'member_session_invalid',
            category: 'authentication_required',
          ).instance,
        ),
        storage: MemberSessionStorage(sessionStore),
      );

      final session = await repository.verifySession(
        'old-token',
        cached: cachedSession('old-token'),
      );

      expect(session, isNull);
      expect(sessionStore.accessToken, 'new-token');
      expect(sessionStore.memberProfileJson, isNotNull);
    });
  });
}
