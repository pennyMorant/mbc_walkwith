import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/diagnostics/unexpected_error_reporting.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/bible/application/study_annotation_actions.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_repository_fakes.dart';

/// A failed session restore is reported by its owner, once. Study writes
/// that wait on the session, and the screens that report what those writes
/// throw, do not report it again.
void main() {
  Future<(ProviderContainer, LocalAppErrorReporter)> failedRestore({
    bool backendDown = false,
  }) async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext_1'});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final FakeSessionStore sessionStore;
    final MemberSessionDio dio;
    if (backendDown) {
      // A stored token without a cached profile while the backend is down:
      // the restore fails with an ApiError, which the owner skips.
      sessionStore = FakeSessionStore()..accessToken = 'member-token';
      dio = MemberSessionDio.error(
        statusCode: 503,
        code: 'service_unavailable',
        category: 'external_dependency_failed',
      );
    } else {
      // Secure storage cannot be read while the device is locked.
      sessionStore = UnreadableSessionStore()
        ..accessToken = 'member-token'
        ..memberProfileJson = jsonEncode(memberJson);
      dio = MemberSessionDio.success();
    }
    final apiClient = ApiClient(config: normalConfig, dio: dio.instance);
    final container = ProviderContainer(
      retry: (_, _) => null,
      overrides: [
        apiClientProvider.overrideWithValue(apiClient),
        appErrorReporterProvider.overrideWithValue(reporter),
        sharedPreferencesProvider.overrideWithValue(preferences),
        // Never reached: the account key fails first.
        studyRepositoryProvider.overrideWithValue(_UnusedStudyRepository()),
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
      throwsA(anything),
    );
    return (container, reporter);
  }

  /// What the Bible reader does on every chapter open, and the verse sheet
  /// on a bookmark; then what the reading plans page does with a failed
  /// status change.
  Future<void> writeAndReport(ProviderContainer container) async {
    final annotations = container.read(studyAnnotationActionsProvider);
    await expectLater(
      annotations.saveReadingProgress(bookId: 'JHN', chapter: 3),
      throwsA(anything),
    );
    await expectLater(
      annotations.setVerseBookmark(verseId: 'JHN.3.16', isBookmarked: true),
      throwsA(anything),
    );
    try {
      await container
          .read(readingPlanActionsProvider)
          .updateStatus('assignment-1', ReadingPlanAssignmentStatus.paused);
      fail('The status change should wait on the failed restore.');
    } catch (error, stack) {
      container
          .read(appErrorReporterProvider)
          .reportUnlessExpected(
            error,
            stack,
            context: 'changing a reading plan',
          );
    }
  }

  test(
    'a restore that broke on the device is reported by its owner only',
    () async {
      final (container, reporter) = await failedRestore();
      expect(reporter.recentReports, hasLength(1));

      await writeAndReport(container);

      expect(reporter.recentReports.map((report) => report.context), [
        'restoring the stored member session',
      ]);
    },
  );

  test(
    'a restore the backend could not answer is reported by no one',
    () async {
      final (container, reporter) = await failedRestore(backendDown: true);

      await writeAndReport(container);

      expect(reporter.recentReports, isEmpty);
    },
  );
}

class _UnusedStudyRepository extends Fake implements StudyRepository {}
