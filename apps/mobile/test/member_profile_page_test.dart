import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/member_auth/application/member_sign_out_coordinator.dart';
import 'package:mbc_walkwith/features/mine/presentation/member_profile_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_repository_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  testWidgets('profile form adopts the canonical member returned after save', (
    tester,
  ) async {
    final repository = _CanonicalProfileRepository();

    final l10n = await _pumpProfilePage(
      tester,
      repository,
      LocalAppErrorReporter(logToConsole: false),
    );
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
    expect(repository.sentChanges, {
      MemberProfileField.displayName: '  Updated Member  ',
      MemberProfileField.phone: '626 555 0100',
    });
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

  testWidgets('a failed save says what to do and reports the request schema '
      'refusing it without what the member typed', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final repository = _CanonicalProfileRepository();
    final l10n = await _pumpProfilePage(tester, repository, reporter);

    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberAddressLabel),
      '1 Synthetic Way',
    );
    // The request schema refused what the form let through: the App and the
    // contract disagree. Its message is developer text and its details
    // repeat what the member typed.
    repository.updateError = const ApiError(
      message: 'Request validation failed.',
      statusCode: 400,
      requestId: 'req-profile-1',
      code: 'validation_failed',
      category: ApiErrorCategory.validationError,
      details: {
        'formErrors': ['Unrecognized key(s) in object: \'Synthetic Way\''],
        'fieldErrors': {
          'address': ['Invalid input: "1 Synthetic Way"'],
        },
      },
    );
    await _tapSave(tester, l10n);
    expect(find.text(l10n.formRequestInvalidError), findsOneWidget);
    expect(find.text('Request validation failed.'), findsNothing);
    final rejection = reporter.recentReports.single;
    expect(rejection.context, 'saving the member profile');
    expect(rejection.errorType, 'RequestSchemaRejection');
    expect(rejection.description, contains('req-profile-1'));
    expect(rejection.description, contains('fields=[address]'));
    for (final typed in ['Synthetic', 'Way']) {
      expect(rejection.toLogString(), isNot(contains(typed)), reason: typed);
    }

    // A backend refusal the member can act on is shown, not reported.
    repository.updateError = const ApiError(
      message: 'Too many requests.',
      statusCode: 429,
      code: 'rate_limited',
      category: ApiErrorCategory.rateLimited,
    );
    await _tapSave(tester, l10n);
    expect(reporter.recentReports, hasLength(1));

    // A malformed answer is a bug: shown as the failure and reported.
    repository.updateError = const FormatException('Member field is missing');
    await _tapSave(tester, l10n);
    expect(find.text(l10n.memberProfileRequestError), findsOneWidget);
    expect(reporter.recentReports.map((report) => report.context), [
      'saving the member profile',
      'saving the member profile',
    ]);
  });

  testWidgets('a save the backend accepted is saved although the device '
      'cannot store it, and that is reported once', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final store = FakeSessionStore()
      ..accessToken = 'member-token'
      ..memberProfileJson = jsonEncode(memberJson)
      ..profileWriteFails = true;
    final backend = _ProfileBackend();
    final apiClient = ApiClient(config: normalConfig, dio: backend.dio);
    final l10n = await _pumpProfilePage(
      tester,
      MemberSessionRepository(
        apiClient: apiClient,
        storage: MemberSessionStorage(store),
        errorReporter: reporter,
      ),
      reporter,
      restoreWith: apiClient,
    );

    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberAddressLabel),
      '1 Synthetic Way',
    );
    await _tapSave(tester, l10n);

    expect(backend.patches, [
      {'address': '1 Synthetic Way'},
    ]);
    expect(find.text(l10n.memberProfileSaved), findsOneWidget);
    expect(find.text(l10n.memberProfileRequestError), findsNothing);
    expect(_fieldText(tester, l10n.memberAddressLabel), '1 Synthetic Way');
    expect(reporter.recentReports.map((report) => report.context), [
      'storing the saved member profile',
    ]);
  });

  testWidgets('a text longer than its field takes sends nothing and says '
      'so', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final repository = _CanonicalProfileRepository();
    final l10n = await _pumpProfilePage(tester, repository, reporter);

    // 121 characters fit the field's counter; the contract counts the 242
    // UTF-16 code units these emoji take.
    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberAddressLabel),
      '🏠' * 121,
    );
    await _tapSave(tester, l10n);

    expect(repository.updateCount, 0);
    expect(repository.sentChanges, isNull);
    expect(find.text(l10n.textTooLongError(240)), findsOneWidget);
    expect(reporter.recentReports, isEmpty);
    // Each text field counts toward the contract's limit.
    expect(
      {
        for (final hint in [
          l10n.memberNameLabel,
          l10n.memberPhoneLabel,
          l10n.memberAddressLabel,
          l10n.memberEmergencyContactNameLabel,
          l10n.memberEmergencyContactPhoneLabel,
        ])
          hint: tester
              .widget<TextField>(find.widgetWithText(TextField, hint))
              .maxLength,
      }.values,
      [120, 40, 240, 120, 60],
    );
  });

  testWidgets('a blank name or a year the contract does not take is refused '
      'before the profile is sent', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final repository = _CanonicalProfileRepository();
    final l10n = await _pumpProfilePage(tester, repository, reporter);

    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberNameLabel),
      '   ',
    );
    await _tapSave(tester, l10n);
    expect(find.text(l10n.memberProfileNameRequiredError), findsOneWidget);

    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberNameLabel),
      'Original Member',
    );
    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberBaptizedYearLabel),
      '1899',
    );
    await _tapSave(tester, l10n);
    expect(find.text(l10n.memberProfileDateValidationError), findsOneWidget);

    expect(repository.updateCount, 0);
    expect(repository.sentChanges, isNull);
    expect(reporter.recentReports, isEmpty);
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

  testWidgets('a profile that arrives later refills the form, and a save '
      'sends only the edited field', (tester) async {
    final repository = _CanonicalProfileRepository();
    late ControlledMemberSessionNotifier session;
    final l10n = await _pumpProfilePage(
      tester,
      repository,
      LocalAppErrorReporter(logToConsole: false),
      memberSession: memberSessionProvider.overrideWith(
        () => session = ControlledMemberSessionNotifier(
          Future.value(_initialSession),
        ),
      ),
    );

    // The startup check adopts the canonical profile after the form filled.
    session.adopt(_sessionWith(address: 'New Street'));
    await tester.pumpAndSettle();
    expect(_fieldText(tester, l10n.memberAddressLabel), 'New Street');

    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberPhoneLabel),
      '626 555 0199',
    );
    await _tapSave(tester, l10n);

    expect(repository.sentChanges, {MemberProfileField.phone: '626 555 0199'});
  });

  testWidgets('unsaved edits are kept when the profile changes, and a save '
      'never writes the older copy back', (tester) async {
    final repository = _CanonicalProfileRepository();
    late ControlledMemberSessionNotifier session;
    final l10n = await _pumpProfilePage(
      tester,
      repository,
      LocalAppErrorReporter(logToConsole: false),
      memberSession: memberSessionProvider.overrideWith(
        () => session = ControlledMemberSessionNotifier(
          Future.value(_initialSession),
        ),
      ),
    );
    await tester.enterText(
      find.widgetWithText(TextField, l10n.memberAddressLabel),
      'Edited Street',
    );

    // An admin changed the phone while the member was typing.
    session.adopt(_sessionWith(phone: '(626) 555-0142'));
    await tester.pumpAndSettle();
    expect(_fieldText(tester, l10n.memberAddressLabel), 'Edited Street');

    await _tapSave(tester, l10n);

    expect(repository.sentChanges, {
      MemberProfileField.address: 'Edited Street',
    });
  });

  testWidgets('shows the group name, never the group id', (tester) async {
    final grouped = _sessionWith(fellowshipGroupId: _groupId);
    final l10n = await _pumpProfilePage(
      tester,
      _CanonicalProfileRepository(),
      LocalAppErrorReporter(logToConsole: false),
      memberSession: memberSessionOverride(grouped),
      groups: [_group(_groupId, 'Friday Fellowship')],
    );

    expect(find.text('Friday Fellowship'), findsOneWidget);
    expect(find.text(_groupId), findsNothing);
    expect(find.text(l10n.memberGroupLabel), findsOneWidget);
  });

  testWidgets('hides the group when the member\'s groups do not name it', (
    tester,
  ) async {
    final l10n = await _pumpProfilePage(
      tester,
      _CanonicalProfileRepository(),
      LocalAppErrorReporter(logToConsole: false),
      memberSession: memberSessionOverride(
        _sessionWith(fellowshipGroupId: _groupId),
      ),
    );

    expect(find.text(_groupId), findsNothing);
    expect(find.text(l10n.memberGroupLabel), findsNothing);
  });
}

/// With [restoreWith], the App's session owner restores the session from
/// [repository], which sends through that client.
Future<AppLocalizations> _pumpProfilePage(
  WidgetTester tester,
  MemberSessionRepository repository,
  AppErrorReporter reporter, {
  Override? signOut,
  Override? memberSession,
  ApiClient? restoreWith,
  List<MinistryGroup> groups = const [],
}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionRepositoryProvider.overrideWithValue(repository),
        if (restoreWith != null)
          apiClientProvider.overrideWithValue(restoreWith)
        else
          memberSession ?? memberSessionOverride(_initialSession),
        myMinistryGroupsProvider.overrideWith(
          (ref) => loadedForCurrentMember(ref, groups),
        ),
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

String? _fieldText(WidgetTester tester, String hint) {
  return tester
      .widget<TextField>(find.widgetWithText(TextField, hint))
      .controller
      ?.text;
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
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(config: _config),
        storage: MemberSessionStorage(_MemorySessionStore()),
      );

  int updateCount = 0;
  Object? updateError;
  Map<MemberProfileField, Object?>? sentChanges;

  @override
  Future<MemberSession> updateProfile(
    MemberSession session,
    Map<MemberProfileField, Object?> changes,
  ) async {
    if (updateError case final error?) throw error;
    updateCount += 1;
    sentChanges = changes;
    return const MemberSession(
      accessToken: 'member-token',
      member: MemberProfile(
        id: 'member-1',
        email: 'member@example.com',
        displayName: 'Updated Member',
        phone: '(626) 555-0100',
        roles: [MemberRole.member],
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

/// `/member/auth/me` answers the stored profile, and `PATCH /member/profile`
/// saves the fields it is sent.
class _ProfileBackend {
  _ProfileBackend() {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (options.method == 'PATCH') {
            patches.add(Map<String, Object?>.from(options.data as Map));
            member = {...member, ...patches.last};
          }
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: {
                'data': {'member': member},
              },
            ),
          );
        },
      ),
    );
  }

  final Dio dio = Dio(BaseOptions(baseUrl: normalConfig.apiBaseUrl));
  final List<Map<String, Object?>> patches = [];
  Map<String, Object?> member = memberJson;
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
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _groupId = '7d5c2f0e-3b1a-4c8e-9f60-2a4b6c8d0e12';

MemberSession _sessionWith({
  String? phone = '6265550100',
  String? address,
  String? fellowshipGroupId,
}) {
  return MemberSession(
    accessToken: 'member-token',
    member: MemberProfile(
      id: 'member-1',
      email: 'member@example.com',
      displayName: 'Original Member',
      phone: phone,
      address: address,
      roles: const [MemberRole.member],
      appLocale: 'en',
      fellowshipGroupId: fellowshipGroupId,
      notificationSettings: MemberNotificationSettings.defaults,
    ),
  );
}

MinistryGroup _group(String id, String name) {
  return MinistryGroup(
    id: id,
    name: name,
    description: '',
    meetingTime: '',
    location: '',
    leaderName: '',
    visibility: VisibilityLevel.members,
    status: MinistryGroupStatus.active,
    capacity: null,
    memberCount: 8,
    myApplicationId: null,
    myApplicationStatus: null,
    myMembershipStatus: GroupMembershipStatus.active,
  );
}
