import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/features/study/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/study/application/reading_plan_checkin_sync.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_checkin_queue.dart';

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
}

class _BrokenFlushActions extends ReadingPlanActions {
  _BrokenFlushActions(super.ref);

  @override
  Future<ReadingPlanCheckinFlushResult> flushPendingCheckins() async {
    throw StateError('saving the check-in queue failed');
  }
}
