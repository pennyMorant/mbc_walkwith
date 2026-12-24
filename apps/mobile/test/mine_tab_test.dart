import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/mine/presentation/mine_about_page.dart';
import 'package:mbc_walkwith/features/mine/presentation/mine_settings_page.dart';
import 'package:mbc_walkwith/features/mine/presentation/mine_tab.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermon_audio_cache_manager.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('mine tab surfaces member overview, bento, and service list', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
          memberSessionOverride(
            const MemberSession(
              accessToken: 'member-token',
              member: MemberProfile(
                id: 'member-1',
                email: 'member@example.com',
                displayName: 'Test Member',
                roles: [MemberRole.member],
                appLocale: 'en',
                fellowshipGroupId: null,
                notificationSettings: MemberNotificationSettings.defaults,
              ),
            ),
          ),
          myMinistryGroupsProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const [
              MinistryGroup(
                id: 'group-1',
                name: 'Friday Fellowship',
                description: 'Weekly fellowship.',
                meetingTime: 'Friday 7 PM',
                location: 'Room 201',
                leaderName: 'Leader',
                visibility: VisibilityLevel.members,
                status: MinistryGroupStatus.active,
                capacity: null,
                memberCount: 8,
                myApplicationId: null,
                myApplicationStatus: null,
                myMembershipStatus: GroupMembershipStatus.active,
              ),
            ]),
          ),
          myCoursesProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const [
              CourseLearning(
                id: 'course-1',
                title: 'Foundations',
                description: 'Member class.',
                teacherName: 'Pastor',
                location: 'Room 101',
                scheduleText: 'Sunday',
                visibility: VisibilityLevel.members,
                status: CourseStatus.open,
                capacity: null,
                enrolledCount: 5,
                lessonCount: 4,
                myEnrollmentStatus: CourseEnrollmentStatus.enrolled,
                myCompletedLessonCount: 1,
                lessons: [],
              ),
              CourseLearning(
                id: 'course-2',
                title: 'Discipleship',
                description: 'Cancelled class.',
                teacherName: 'Pastor',
                location: 'Room 102',
                scheduleText: 'Sunday',
                visibility: VisibilityLevel.members,
                status: CourseStatus.open,
                capacity: null,
                enrolledCount: 5,
                lessonCount: 4,
                myEnrollmentStatus: CourseEnrollmentStatus.cancelled,
                myCompletedLessonCount: 0,
                lessons: [],
              ),
            ]),
          ),
          servingAssignmentsProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, [
              ServingAssignment(
                id: 'serving-1',
                teamName: 'Hospitality',
                roleName: 'Usher',
                title: 'Sunday usher',
                startsAt: DateTime.utc(2026, 7, 5, 16),
                endsAt: null,
                location: 'Sanctuary',
                status: ServingAssignmentStatus.scheduled,
                note: '',
                responseNote: '',
              ),
            ]),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MineTab(),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('My church life'), findsNothing);
    expect(find.text('Test Member'), findsOneWidget);
    expect(find.text('member@example.com'), findsOneWidget);
    expect(find.text('Active'), findsOneWidget);
    expect(find.text('Member'), findsOneWidget);
    expect(find.text('active'), findsNothing);
    expect(find.text('member'), findsNothing);
    expect(find.text('Friday Fellowship'), findsOneWidget);
    expect(find.text('1 class'), findsOneWidget);
    expect(find.text('1 serving role'), findsOneWidget);
    expect(find.text('mock_foundations'), findsNothing);
    expect(find.text('Edit profile'), findsNothing);
    await tester.scrollUntilVisible(find.text('Preferences'), 240);
    expect(find.text('Preferences'), findsOneWidget);
    expect(find.text('Giving and annual statements'), findsOneWidget);
    expect(find.text('About'), findsOneWidget);
  });

  testWidgets('mine tab shows no guest card while the session restores', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final session = Completer<MemberSession?>();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
          memberSessionOverrideWith(() => session.future),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MineTab(),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
    final l10n = AppLocalizations.of(tester.element(find.byType(MineTab)))!;
    const restoring = ValueKey('mine-session-restoring');

    expect(find.byKey(restoring), findsOneWidget);
    expect(find.text(l10n.memberOptionalSignInTitle), findsNothing);

    session.complete(null);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.byKey(restoring), findsNothing);
    expect(find.text(l10n.memberOptionalSignInTitle), findsOneWidget);
  });

  testWidgets('clearing offline audio still works after the page closes', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final cache = _ClearRecordingAudioCache();
    final showPage = ValueNotifier(true);
    addTearDown(showPage.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          sermonAudioCacheManagerProvider.overrideWithValue(cache),
          sermonAudioCacheStatsProvider.overrideWith(
            (ref) => Stream.value(
              const SermonAudioCacheStats(count: 1, totalBytes: 1024),
            ),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: ValueListenableBuilder<bool>(
            valueListenable: showPage,
            builder: (context, show, _) =>
                show ? const MineSettingsPage() : const SizedBox(),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Clear'), 240);
    await tester.ensureVisible(find.text('Clear'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Clear'));
    await tester.pumpAndSettle();
    expect(find.text('Clear offline sermon audio?'), findsOneWidget);

    // The settings page goes away while the confirmation is still open.
    showPage.value = false;
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton, 'Clear'));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(cache.cleared, isTrue);
  });

  testWidgets('offline audio that cannot be cleared is reported and the '
      'member is told', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final cache = _ClearRecordingAudioCache()
      ..clearError = const FileSystemException('sermon_audio is read-only');
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appErrorReporterProvider.overrideWithValue(reporter),
          sermonAudioCacheManagerProvider.overrideWithValue(cache),
          sermonAudioCacheStatsProvider.overrideWith(
            (ref) => Stream.value(
              const SermonAudioCacheStats(count: 1, totalBytes: 1024),
            ),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MineSettingsPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Clear'), 240);
    await tester.ensureVisible(find.text('Clear'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Clear'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Clear'));
    await tester.pumpAndSettle();

    expect(
      find.text('Could not clear offline sermon audio. Please try again.'),
      findsOneWidget,
    );
    expect(find.text('Offline sermon audio cleared.'), findsNothing);
    expect(reporter.recentReports.map((report) => report.context), [
      'clearing offline sermon audio',
    ]);
  });

  testWidgets('mine settings and about secondary pages render details', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MineSettingsPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Preferences'), findsOneWidget);
    expect(find.text('Notification permission'), findsOneWidget);

    // A new key mounts a fresh ProviderScope; Riverpod rejects changing the
    // override list of an existing scope.
    await tester.pumpWidget(
      ProviderScope(
        key: const ValueKey('mine-about-scope'),
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MineAboutPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('About'), findsOneWidget);
    expect(find.text('App version'), findsOneWidget);
  });
}

class _ClearRecordingAudioCache extends SermonAudioCacheManager {
  _ClearRecordingAudioCache()
    : super(
        rootDirectory: Directory.systemTemp,
        errorReporter: LocalAppErrorReporter(logToConsole: false),
      );

  bool cleared = false;
  Object? clearError;

  @override
  Future<void> clearAll() async {
    final error = clearError;
    if (error != null) {
      throw error;
    }
    cleared = true;
  }
}
