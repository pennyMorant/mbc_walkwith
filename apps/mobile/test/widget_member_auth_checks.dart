part of 'widget_test.dart';

void registerMemberAuthWidgetChecks() {
  testWidgets('the App follows account changes to delete statement PDFs', (
    tester,
  ) async {
    var followed = false;
    final harness = await _testApp(
      providerOverrides: [
        givingStatementCleanupProvider.overrideWith((ref) => followed = true),
      ],
    );
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));

    expect(followed, isTrue);
  });

  testWidgets(
    'member sign-in renders unified email and password flow on a small screen',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(320, 640));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final harness = await _localizedApp(locale: const Locale('zh'));
      addTearDown(harness.close);

      await tester.pumpWidget(harness.widget);
      await tester.pump();
      GoRouter.of(tester.element(find.byType(Scaffold).first))
          .pushNamed(AppRouteNames.memberLoginEmail);
      await _pumpUntilFound(tester, find.text('欢迎回来'));

      expect(
        find.byKey(const ValueKey('member_auth_brand_logo')),
        findsNothing,
      );
      expect(find.text('欢迎回来'), findsOneWidget);
      expect(find.byType(AppFilledTextField), findsNWidgets(2));
      expect(find.widgetWithText(AppButton, '登录'), findsOneWidget);
      expect(find.text('忘记密码？'), findsOneWidget);
      expect(find.byTooltip('显示密码'), findsOneWidget);
      expect(tester.takeException(), isNull);

      await tester.enterText(find.byType(TextField).first, 'invalid-email');
      await tester.tap(find.widgetWithText(AppButton, '登录'));
      await tester.pump();
      expect(find.text('请输入有效的邮箱地址。'), findsOneWidget);

      await tester.enterText(
        find.byType(TextField).first,
        'member@example.com',
      );
      await tester.pump();
      expect(find.text('请输入有效的邮箱地址。'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('member registration uses shared controls on a small screen', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final harness = await _localizedApp(locale: const Locale('es'));
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    await tester.pump();
    GoRouter.of(tester.element(find.byType(Scaffold).first))
        .pushNamed(AppRouteNames.memberRegister);
    await _pumpUntilFound(tester, find.text('Registrarse'));

    expect(find.byType(AppFilledTextField), findsNWidgets(3));
    expect(find.widgetWithText(AppButton, 'Registrarse'), findsOneWidget);
    expect(find.byTooltip('Mostrar contraseña'), findsNWidgets(2));
    await tester.tap(find.byTooltip('Mostrar contraseña').first);
    await tester.pump();
    expect(find.byTooltip('Ocultar contraseña'), findsOneWidget);
    expect(find.byTooltip('Mostrar contraseña'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('password recovery uses shared controls on a small screen', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final harness = await _localizedApp(locale: const Locale('es'));
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    await tester.pump();
    GoRouter.of(tester.element(find.byType(Scaffold).first)).pushNamed(
      AppRouteNames.memberPasswordRecovery,
      extra: 'member@example.com',
    );
    await _pumpUntilFound(tester, find.text('Restablecer contraseña'));

    expect(find.byType(AppFilledTextField), findsOneWidget);
    expect(find.widgetWithText(AppButton, 'Siguiente'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('email verification uses shared controls on a small screen', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final harness = await _localizedApp(locale: const Locale('es'));
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    await tester.pump();
    GoRouter.of(tester.element(find.byType(Scaffold).first)).pushNamed(
      AppRouteNames.memberEmailVerification,
      extra: const MemberCodeRequestResult(
        challengeId: 'challenge',
        expiresInSeconds: 600,
        resendAfterSeconds: 60,
        maskedEmail: 'm***@example.com',
      ),
    );
    await _pumpUntilFound(tester, find.text('Verificar correo'));

    expect(find.byType(AppFilledTextField), findsOneWidget);
    expect(find.widgetWithText(AppButton, 'Verificar correo'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  group('leaving the sign-in screens', () {
    Finder signInPage() => find.byType(MemberLoginEmailPage);

    Future<(GoRouter, _ResetRepository)> openApp(WidgetTester tester) async {
      final repository = _ResetRepository();
      final harness = await _localizedApp(
        locale: const Locale('en'),
        providerOverrides: [
          memberSessionRepositoryProvider.overrideWithValue(repository),
        ],
      );
      addTearDown(harness.close);
      await tester.pumpWidget(harness.widget);
      await tester.pump();
      return (
        GoRouter.of(tester.element(find.byType(Scaffold).first)),
        repository,
      );
    }

    Future<void> resetPassword(WidgetTester tester, String email) async {
      await _pumpUntilFound(tester, find.byType(MemberPasswordRecoveryPage));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), email);
      await tester.tap(find.widgetWithText(AppButton, 'Next'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, '123456');
      await tester.enterText(find.byType(TextField).last, 'synthetic-pass');
      await tester.tap(find.widgetWithText(AppButton, 'Reset password'));
      await tester.pumpAndSettle();
    }

    void expectSignInFor(WidgetTester tester, String email) {
      expect(signInPage(), findsOneWidget);
      expect(find.byType(MemberPasswordRecoveryPage), findsNothing);
      expect(find.widgetWithText(TextField, email), findsOneWidget);
    }

    testWidgets('a password reset returns to the sign-in page that opened it, '
        'with the email, and back leaves as a guest', (tester) async {
      final (router, _) = await openApp(tester);
      unawaited(router.pushNamed(AppRouteNames.mineAbout));
      await _pumpUntilFound(tester, find.byType(MineAboutPage));
      unawaited(router.pushNamed(AppRouteNames.memberLoginEmail));
      await _pumpUntilFound(tester, signInPage());
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, 'old@example.com');
      await tester.enterText(find.byType(TextField).last, 'forgotten');
      await tester.tap(find.text('Forgot password?'));

      await resetPassword(tester, 'member@example.com');

      expectSignInFor(tester, 'member@example.com');
      expect(
        tester.widget<TextField>(find.byType(TextField).last).controller!.text,
        isEmpty,
      );

      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(signInPage(), findsNothing);
      expect(find.byType(MineAboutPage), findsOneWidget);
    });

    testWidgets('a password reset opened from another screen signs in over '
        'that screen', (tester) async {
      final (router, _) = await openApp(tester);
      unawaited(router.pushNamed(AppRouteNames.mineAbout));
      await _pumpUntilFound(tester, find.byType(MineAboutPage));
      unawaited(router.pushNamed(AppRouteNames.memberPasswordRecovery));

      await resetPassword(tester, 'member@example.com');

      expectSignInFor(tester, 'member@example.com');
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(find.byType(MineAboutPage), findsOneWidget);
    });

    testWidgets('a sign-in screen with nothing below it leaves for Mine', (
      tester,
    ) async {
      final (router, _) = await openApp(tester);
      for (final path in [
        AppRoutePaths.memberLoginEmail,
        AppRoutePaths.memberRegister,
        AppRoutePaths.memberEmailVerification,
        AppRoutePaths.memberPasswordRecovery,
      ]) {
        router.go(path);
        await tester.pumpAndSettle();
        expect(router.state.uri.path, path);
        expect(router.canPop(), isFalse);

        await tester.tap(find.byTooltip('Back'));
        await tester.pumpAndSettle();
        expect(router.state.uri.path, AppRoutePaths.mine, reason: path);
      }

      // The same after a reset with nothing below it.
      router.go(AppRoutePaths.memberPasswordRecovery);
      await resetPassword(tester, 'member@example.com');
      expectSignInFor(tester, 'member@example.com');
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(router.state.uri.path, AppRoutePaths.mine);
    });

    testWidgets('a verification without a request opens registration over the '
        'screen it was opened from', (tester) async {
      final (router, _) = await openApp(tester);
      unawaited(router.pushNamed(AppRouteNames.mineAbout));
      await _pumpUntilFound(tester, find.byType(MineAboutPage));
      unawaited(router.pushNamed(AppRouteNames.memberEmailVerification));
      await _pumpUntilFound(tester, find.byType(MemberEmailVerificationPage));
      await tester.pumpAndSettle();

      await tester.tap(find.byType(AppButton));
      await tester.pumpAndSettle();
      expect(find.byType(MemberRegistrationPage), findsOneWidget);

      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(find.byType(MineAboutPage), findsOneWidget);
    });

    testWidgets('a running request keeps its screen open', (tester) async {
      final (router, repository) = await openApp(tester);
      final answer = repository.codeRequest = Completer();
      router.go(AppRoutePaths.memberPasswordRecovery);
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'member@example.com');
      await tester.tap(find.widgetWithText(AppButton, 'Next'));
      await tester.pump();

      await tester.tap(find.byTooltip('Back'));
      await tester.pump(const Duration(milliseconds: 500));
      expect(router.state.uri.path, AppRoutePaths.memberPasswordRecovery);

      answer.complete(_resetCodeRequest);
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(router.state.uri.path, AppRoutePaths.mine);
    });
  });
}

const _resetCodeRequest = MemberCodeRequestResult(
  challengeId: 'challenge',
  expiresInSeconds: 600,
  resendAfterSeconds: 60,
);

/// Accepts a password reset, answering the code request when
/// [codeRequest] completes, or at once without one.
class _ResetRepository extends MemberSessionRepository {
  _ResetRepository()
    : super(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(config: _testAppConfig),
        storage: MemberSessionStorage(FakeSessionStore()),
      );

  Completer<MemberCodeRequestResult>? codeRequest;

  @override
  Future<MemberCodeRequestResult> requestPasswordReset({
    required String email,
  }) async => await codeRequest?.future ?? _resetCodeRequest;

  @override
  Future<void> confirmPasswordReset({
    required String challengeId,
    required String code,
    required String password,
  }) async {}
}
