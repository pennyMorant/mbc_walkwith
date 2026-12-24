import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_auth_code_limit.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';
import 'package:mbc_walkwith/features/member_auth/data/member_federated_auth_service.dart';
import 'package:mbc_walkwith/features/member_auth/domain/member_federated_sign_in.dart';
import 'package:mbc_walkwith/features/member_auth/presentation/member_email_verification_page.dart';
import 'package:mbc_walkwith/features/member_auth/presentation/member_login_email_page.dart';
import 'package:mbc_walkwith/features/member_auth/presentation/member_login_password_page.dart';
import 'package:mbc_walkwith/features/member_auth/presentation/member_password_recovery_page.dart';
import 'package:mbc_walkwith/features/member_auth/presentation/member_registration_page.dart';
import 'package:mbc_walkwith/features/member_auth/presentation/widgets/member_federated_auth_actions.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

typedef _Submit = Future<void> Function(
  WidgetTester tester,
  AppLocalizations l10n,
);

void main() {
  final cases = <({String context, Widget page, _Submit submit})>[
    (
      context: 'signing in with a password',
      page: const MemberLoginPasswordPage(email: 'member@example.com'),
      submit: (tester, l10n) async {
        await tester.enterText(find.byType(TextField).last, 'synthetic-pass');
        await tester.tap(
          find.widgetWithText(AppButton, l10n.memberSignInAction),
        );
      },
    ),
    (
      context: 'signing in with a password',
      page: const MemberLoginEmailPage(initialEmail: 'member@example.com'),
      submit: (tester, l10n) async {
        await tester.enterText(find.byType(TextField).last, 'synthetic-pass');
        await tester.tap(
          find.widgetWithText(AppButton, l10n.memberSignInAction),
        );
      },
    ),
    (
      context: 'registering a member account',
      page: const MemberRegistrationPage(),
      submit: (tester, l10n) async {
        final fields = find.byType(TextField);
        await tester.enterText(fields.at(0), 'member@example.com');
        await tester.enterText(fields.at(1), 'synthetic-pass');
        await tester.enterText(fields.at(2), 'synthetic-pass');
        await tester.tap(
          find.widgetWithText(AppButton, l10n.memberRegisterAction).last,
        );
      },
    ),
    (
      context: 'verifying a registration email',
      page: const MemberEmailVerificationPage(request: _codeRequest),
      submit: (tester, l10n) async {
        await tester.enterText(find.byType(TextField).first, '123456');
        await tester.tap(
          find.widgetWithText(AppButton, l10n.memberVerifyEmailAction),
        );
      },
    ),
    (
      context: 'requesting a password reset code',
      page: const MemberPasswordRecoveryPage(email: 'member@example.com'),
      submit: (tester, l10n) async {
        await tester.tap(find.widgetWithText(AppButton, l10n.memberNextAction));
      },
    ),
    (
      context: 'confirming a password reset',
      page: const MemberPasswordRecoveryPage(email: 'member@example.com'),
      submit: (tester, l10n) async {
        final next = find.widgetWithText(AppButton, l10n.memberNextAction);
        if (next.evaluate().isNotEmpty) {
          await tester.tap(next);
          await tester.pumpAndSettle();
        }
        final fields = find.byType(TextField);
        await tester.enterText(fields.at(0), '123456');
        await tester.enterText(fields.at(1), 'synthetic-pass');
        await tester.tap(
          find.widgetWithText(AppButton, l10n.memberPasswordResetAction),
        );
      },
    ),
  ];

  for (final (:context, :page, :submit) in cases) {
    testWidgets('${page.runtimeType} reports a failure the backend did not '
        'answer ($context)', (tester) async {
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final repository = _AuthRepository();
      final l10n = await _pump(tester, page, repository, reporter);

      // The backend answered: shown, not reported.
      repository.failWith(
        context,
        const ApiError(
          message: 'Invalid member email or password.',
          statusCode: 401,
          code: 'member_credentials_invalid',
        ),
      );
      await submit(tester, l10n);
      await tester.pumpAndSettle();
      expect(find.text('Invalid member email or password.'), findsOneWidget);
      expect(reporter.recentReports, isEmpty);

      // The backend accepted it, but the session could not be stored.
      repository.failWith(
        context,
        PlatformException(code: 'storage_unavailable'),
      );
      await submit(tester, l10n);
      await tester.pumpAndSettle();
      expect(find.text(l10n.memberAuthRequestError), findsOneWidget);
      expect(reporter.recentReports.map((report) => report.context), [context]);
    });
  }

  // The repository refuses a code longer than the contract before sending.
  for (final (:context, :page, :submit) in cases.where(
    (entry) =>
        entry.context.contains('verifying') ||
        entry.context.startsWith('confirming'),
  )) {
    testWidgets('${page.runtimeType} says a code too long to send is too '
        'long, without reporting it', (tester) async {
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final repository = _AuthRepository();
      final l10n = await _pump(tester, page, repository, reporter);

      repository.failWith(context, const RequestTextTooLong(12));
      await submit(tester, l10n);
      await tester.pumpAndSettle();

      expect(find.text(l10n.textTooLongError(12)), findsOneWidget);
      expect(reporter.recentReports, isEmpty);
      // The code field caps its length without a counter: "6/12" would read
      // as a code of 12 characters.
      expect(find.text('6/12'), findsNothing);
    });
  }

  testWidgets('the Google and Apple buttons show only when this build can '
      'sign in with them', (tester) async {
    for (final available in [false, true]) {
      final l10n = await _pump(
        tester,
        MemberFederatedAuthActions(onSignedIn: () {}),
        _AuthRepository(),
        LocalAppErrorReporter(logToConsole: false),
        federated: _FederatedAuth(available: available),
      );
      final buttons = available ? findsOneWidget : findsNothing;
      expect(find.text(l10n.memberContinueWithGoogle), buttons);
      expect(find.text(l10n.memberContinueWithApple), buttons);
      // A fresh scope for the next build.
      await tester.pumpWidget(const SizedBox.shrink());
    }
  });

  testWidgets('federated sign-in reports provider failures but not a cancel '
      'or a backend answer', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final repository = _AuthRepository();
    final federated = _FederatedAuth();
    await _pump(
      tester,
      MemberFederatedAuthActions(onSignedIn: () {}),
      repository,
      reporter,
      federated: federated,
    );

    Future<void> signIn() async {
      await tester.tap(find.byIcon(Icons.apple));
      await tester.pumpAndSettle();
    }

    federated.error = const MemberFederatedAuthCanceled();
    await signIn();
    federated.error = null;
    repository.firebaseError = const ApiError(
      message: 'Member registration is not open.',
      statusCode: 403,
      code: 'member_registration_closed',
    );
    await signIn();
    expect(reporter.recentReports, isEmpty);

    federated.error = MemberFederatedAuthException(
      'google_sign_in_failed',
      cause: PlatformException(code: 'client_configuration_error'),
    );
    await signIn();
    final report = reporter.recentReports.single;
    expect(report.context, 'signing in with Google or Apple');
    expect(report.description, contains('google_sign_in_failed'));
    expect(report.description, contains('client_configuration_error'));
  });

  testWidgets('federated sign-in shows the backend message when retrying '
      'cannot help', (tester) async {
    final repository = _AuthRepository();
    final l10n = await _pump(
      tester,
      MemberFederatedAuthActions(onSignedIn: () {}),
      repository,
      LocalAppErrorReporter(logToConsole: false),
      federated: _FederatedAuth(),
    );
    final backendAnswers = {
      'member_firebase_identity_conflict':
          'This sign-in identity cannot be linked automatically.',
      'member_account_inactive': 'Member account is not active.',
      'member_auth_rate_limit_exceeded': 'Too many authentication attempts.',
      'member_firebase_token_invalid':
          'The Google or Apple sign-in could not be verified.',
    };
    for (final MapEntry(key: code, value: message) in backendAnswers.entries) {
      repository.firebaseError = ApiError(
        message: message,
        statusCode: 409,
        code: code,
      );
      await tester.tap(find.byIcon(Icons.apple));
      await tester.pumpAndSettle();
      expect(find.text(message), findsOneWidget, reason: code);
      expect(find.text(l10n.memberFederatedSignInFailed), findsNothing);
    }

    // No answer from the backend: trying again can help.
    repository.firebaseError = const ApiError(
      message: 'The connection errored.',
      code: ApiError.networkRequestFailedCode,
      retryable: true,
    );
    await tester.tap(find.byIcon(Icons.apple));
    await tester.pumpAndSettle();
    expect(find.text(l10n.memberFederatedSignInFailed), findsOneWidget);
  });
}

Future<AppLocalizations> _pump(
  WidgetTester tester,
  Widget page,
  _AuthRepository repository,
  AppErrorReporter reporter, {
  _FederatedAuth? federated,
}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionRepositoryProvider.overrideWithValue(repository),
        memberFederatedAuthServiceProvider.overrideWithValue(
          federated ?? _FederatedAuth(available: false),
        ),
        appSettingsProvider.overrideWith((ref) => AppSettings.unavailable),
      ],
      child: MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: Scaffold(body: page),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return AppLocalizations.of(tester.element(find.byWidget(page)))!;
}

class _FederatedAuth implements MemberFederatedAuthService {
  _FederatedAuth({this.available = true});

  final bool available;
  Object? error;

  @override
  bool get isAvailable => available;

  @override
  Future<String> obtainIdToken(MemberFederatedProvider provider) async {
    if (error case final error?) throw error;
    return 'synthetic-firebase-id-token';
  }
}

/// Fails the step named by a report context with the error it is given.
class _AuthRepository extends MemberSessionRepository {
  _AuthRepository()
    : super(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(config: _config),
        storage: MemberSessionStorage(_Store()),
      );

  Object? loginError;
  Object? registerError;
  Object? verifyError;
  Object? resetRequestError;
  Object? resetConfirmError;
  Object? firebaseError;

  void failWith(String context, Object error) {
    switch (context) {
      case 'signing in with a password':
        loginError = error;
      case 'registering a member account':
        registerError = error;
      case 'verifying a registration email':
        verifyError = error;
      case 'requesting a password reset code':
        resetRequestError = error;
      case 'confirming a password reset':
        resetConfirmError = error;
    }
  }

  @override
  Future<({MemberSession? session, bool verified})> restoreSession() async {
    return (session: null, verified: true);
  }

  @override
  Future<MemberSession> login({
    required String email,
    required String password,
  }) async => throw loginError!;

  @override
  Future<MemberRegistrationResult> register({
    required String email,
    required String password,
  }) async => throw registerError!;

  @override
  Future<MemberRegistrationResult> verifyCode({
    required String challengeId,
    required String code,
    String? displayName,
  }) async => throw verifyError!;

  @override
  Future<MemberCodeRequestResult> requestPasswordReset({
    required String email,
  }) async {
    if (resetRequestError case final error?) throw error;
    return _codeRequest;
  }

  @override
  Future<void> confirmPasswordReset({
    required String challengeId,
    required String code,
    required String password,
  }) async => throw resetConfirmError!;

  @override
  Future<MemberRegistrationResult> signInWithFirebase({
    required String idToken,
  }) async => throw firebaseError!;
}

class _Store implements SessionStore {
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

const _codeRequest = MemberCodeRequestResult(
  challengeId: 'synthetic-challenge',
  expiresInSeconds: 600,
  resendAfterSeconds: 60,
);

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
