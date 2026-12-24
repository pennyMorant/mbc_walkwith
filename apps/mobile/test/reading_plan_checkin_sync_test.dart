import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_checkin_sync.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

void main() {
  test('a send that breaks outside the requests is reported', () async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        readingPlanActionsProvider.overrideWith(_BrokenFlushActions.new),
        // The account stays unresolved, so only the explicit send below runs.
        localAccountKeyProvider.overrideWith(
          (ref) => Completer<String>().future,
        ),
      ],
    );

    await container.read(readingPlanCheckinSyncProvider).sendQueued();

    expect(
      reporter.recentReports.single.context,
      'sending queued reading plan check-ins',
    );
    expect(reporter.recentReports.single.errorType, 'StateError');
  });

  test('a failed session restore is left to the session owner to report, '
      'and the check-ins stay queued', () async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext_guest'});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      retry: (_, _) => null,
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverrideWith(
          () => throw const StoredSessionUnreadable('locked'),
        ),
      ],
    );
    final queue = container.read(readingPlanCheckinQueueProvider);
    await queue.enqueue(
      accountKey: 'member:m1',
      assignmentId: 'a1',
      dayId: 'd1',
    );

    // Each return to the foreground sends again.
    final sync = container.read(readingPlanCheckinSyncProvider);
    await sync.sendQueued();
    await sync.sendQueued();

    expect(reporter.recentReports, isEmpty);
    expect(queue.pendingEntries(), hasLength(1));
  });

  test('a provider the send needs that fails for another reason is '
      'reported', () async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      retry: (_, _) => null,
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionOverride(null),
        // SharedPreferences was not set up, so the device id cannot be read.
      ],
    );

    await container.read(readingPlanCheckinSenderProvider).sendQueued();

    expect(
      reporter.recentReports.single.context,
      'sending queued reading plan check-ins',
    );
  });
}

class _BrokenFlushActions extends ReadingPlanActions {
  _BrokenFlushActions(super.ref);

  @override
  Future<ReadingPlanCheckinFlushResult> flushPendingCheckins() async {
    throw StateError('saving the check-in queue failed');
  }
}
