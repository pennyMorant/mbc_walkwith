import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';
import 'package:mbc_walkwith/features/member_auth/application/member_sign_out_coordinator.dart';
import 'package:mbc_walkwith/features/mine/presentation/member_profile_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('profile form adopts the canonical member returned after save', (
    tester,
  ) async {
    final repository = _CanonicalProfileRepository();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          memberSessionRepositoryProvider.overrideWithValue(repository),
          memberSessionOverride(_initialSession),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MemberProfilePage(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final l10n = AppLocalizations.of(
      tester.element(find.byType(MemberProfilePage)),
    )!;
    final nameField = find.widgetWithText(TextField, l10n.memberNameLabel);
    final phoneField = find.widgetWithText(TextField, l10n.memberPhoneLabel);
    await tester.enterText(nameField, '  Updated Member  ');
    await tester.enterText(phoneField, '626 555 0100');

    await tester.scrollUntilVisible(
      find.text(l10n.memberProfileSaveAction),
      240,
      scrollable: find.byType(Scrollable).first,
    );
    // Let the page's entrance animation finish so the tap lands on the button.
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.memberProfileSaveAction));
    await tester.pumpAndSettle();

    expect(repository.updateCount, 1);
    expect(
      tester.widget<TextField>(nameField).controller?.text,
      'Updated Member',
    );
    expect(
      tester.widget<TextField>(phoneField).controller?.text,
      '(626) 555-0100',
    );
    expect(find.text(l10n.memberProfileSaved), findsOneWidget);
  });

  testWidgets('a failed save shows the backend message and reports only '
      'failures the backend did not answer', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final repository = _CanonicalProfileRepository();
    final l10n = await _pumpProfilePage(tester, repository, reporter);

    repository.updateError = const ApiError(
      message: 'Display name is required.',
      statusCode: 400,
      code: 'validation_failed',
    );
    await _tapSave(tester, l10n);
    expect(find.text('Display name is required.'), findsOneWidget);
    expect(reporter.recentReports, isEmpty);

    // The backend saved, but the session could not be stored on the device.
    repository.updateError = PlatformException(code: 'storage_unavailable');
    await _tapSave(tester, l10n);
    expect(find.text(l10n.memberProfileRequestError), findsOneWidget);
    expect(reporter.recentReports.map((report) => report.context), [
      'saving the member profile',
    ]);
  });

  testWidgets('a failed sign-out has its own message and is reported', (
    tester,
  ) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final l10n = await _pumpProfilePage(
      tester,
      _CanonicalProfileRepository(),
      reporter,
      signOut: memberSignOutCoordinatorProvider.overrideWith(
        _FailingSignOutCoordinator.new,
      ),
    );

    await tester.tap(find.byTooltip(l10n.memberSignOutAction));
    await tester.pumpAndSettle();
    await tester.tap(
      find.widgetWithText(FilledButton, l10n.memberSignOutAction),
    );
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text(l10n.memberSignOutError),
      240,
      scrollable: find.byType(Scrollable).first,
    );

    expect(find.text(l10n.memberSignOutError), findsOneWidget);
    expect(find.text(l10n.memberProfileRequestError), findsNothing);
    expect(reporter.recentReports.map((report) => report.context), [
      'signing out',
    ]);
  });
}

Future<AppLocalizations> _pumpProfilePage(
  WidgetTester tester,
  MemberSessionRepository repository,
  AppErrorReporter reporter, {
  Override? signOut,
}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionRepositoryProvider.overrideWithValue(repository),
        memberSessionOverride(_initialSession),
        ?signOut,
      ],
      child: MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: const MemberProfilePage(),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return AppLocalizations.of(tester.element(find.byType(MemberProfilePage)))!;
}

Future<void> _tapSave(WidgetTester tester, AppLocalizations l10n) async {
  await tester.scrollUntilVisible(
    find.text(l10n.memberProfileSaveAction),
    240,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text(l10n.memberProfileSaveAction));
  await tester.pumpAndSettle();
}

/// Sign-out failing the way a bug would: the session owner and the push
/// revoke no longer throw for storage or backend failures.
class _FailingSignOutCoordinator extends MemberSignOutCoordinator {
  _FailingSignOutCoordinator(super.ref);

  @override
  Future<void> signOut() async {
    throw StateError('sign-out failed');
  }
}

class _CanonicalProfileRepository extends MemberSessionRepository {
  _CanonicalProfileRepository()
    : super(
        apiClient: ApiClient(config: _config),
        sessionStore: _MemorySessionStore(),
      );

  int updateCount = 0;
  Object? updateError;

  @override
  Future<MemberSession> updateProfile(
    MemberSession session, {
    required String displayName,
    String? phone,
    String? address,
    int? faithStartYear,
    int? baptizedYear,
    String? joinedChurchAt,
    String? emergencyContactName,
    String? emergencyContactPhone,
  }) async {
    if (updateError case final error?) throw error;
    updateCount += 1;
    return const MemberSession(
      accessToken: 'member-token',
      member: MemberProfile(
        id: 'member-1',
        email: 'member@example.com',
        displayName: 'Updated Member',
        phone: '(626) 555-0100',
        roles: ['member'],
        appLocale: 'en',
        fellowshipGroupId: null,
        notificationSettings: MemberNotificationSettings.defaults,
      ),
    );
  }
}

class _MemorySessionStore implements SessionStore {
  @override
  Future<void> clearAccessToken() async {}

  @override
  Future<void> clearMemberProfileJson() async {}

  @override
  Future<void> clearSession() async {}

  @override
  Future<String?> readAccessToken() async => null;

  @override
  Future<String?> readMemberProfileJson() async => null;

  @override
  Future<void> writeAccessToken(String accessToken) async {}

  @override
  Future<void> writeMemberProfileJson(String profileJson) async {}
}

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

const _initialSession = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Original Member',
    phone: '6265550100',
    roles: ['member'],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
