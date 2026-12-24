import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';
import 'package:mbc_walkwith/shared/utils/session_retry.dart';

void main() {
  testWidgets(
    'retrying data after a failed restore restores the session again',
    (tester) async {
      final repository = _FlakyRestoreRepository();
      await tester.pumpWidget(_app(repository));
      await tester.pumpAndSettle();

      expect(find.text('error'), findsOneWidget);
      expect(repository.restoreCalls, 1);

      repository.failing = false;
      await tester.tap(find.text('retry'));
      await tester.pumpAndSettle();

      expect(find.text('guest list'), findsOneWidget);
      expect(repository.restoreCalls, 2);
    },
  );

  testWidgets('a retry while the session restores again starts no second '
      'restore', (tester) async {
    final repository = _FlakyRestoreRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();
    expect(repository.restoreCalls, 1);

    repository
      ..failing = false
      ..pending = Completer<void>();
    await tester.tap(find.text('retry'));
    await tester.pump();
    await tester.tap(find.text('retry'));
    await tester.pump();
    expect(repository.restoreCalls, 2);

    repository.pending!.complete();
    await tester.pumpAndSettle();
    expect(find.text('guest list'), findsOneWidget);
    expect(repository.restoreCalls, 2);
  });

  testWidgets('retrying data does not restore a healthy session again', (
    tester,
  ) async {
    final repository = _FlakyRestoreRepository()..failing = false;
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();
    expect(find.text('guest list'), findsOneWidget);

    await tester.tap(find.text('retry'));
    await tester.pumpAndSettle();

    expect(find.text('guest list'), findsOneWidget);
    expect(repository.restoreCalls, 1);
  });
}

/// Public content that, like the life feeds, waits for the current member.
final _publicListProvider = FutureProvider<String>((ref) async {
  final member = await ref.watch(currentMemberProvider.future);
  return member == null ? 'guest list' : 'member list';
});

Widget _app(_FlakyRestoreRepository repository) {
  return ProviderScope(
    retry: (_, _) => null,
    overrides: [memberSessionRepositoryProvider.overrideWithValue(repository)],
    child: MaterialApp(
      home: Consumer(
        builder: (context, ref, _) {
          final list = ref.watch(_publicListProvider);
          return Column(
            children: [
              Text(
                list.when(
                  data: (value) => value,
                  loading: () => 'loading',
                  error: (_, _) => 'error',
                ),
              ),
              TextButton(
                onPressed: () =>
                    retryAfterSessionError(ref, _publicListProvider),
                child: const Text('retry'),
              ),
            ],
          );
        },
      ),
    ),
  );
}

class _FlakyRestoreRepository extends MemberSessionRepository {
  _FlakyRestoreRepository()
    : super(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(
          config: const AppConfig(
            apiBaseUrl: 'http://localhost:3020/v1',
            useMockRemoteData: false,
          ),
        ),
        storage: MemberSessionStorage(
          const SecureSessionStore(secureStorage: FlutterSecureStorage()),
        ),
      );

  bool failing = true;
  int restoreCalls = 0;

  /// Holds the next restore until completed.
  Completer<void>? pending;

  @override
  Future<({MemberSession? session, bool verified})> restoreSession() async {
    restoreCalls += 1;
    await pending?.future;
    if (failing) {
      throw const StoredSessionUnreadable('locked');
    }
    return (session: null, verified: true);
  }
}
