part of 'widget_test.dart';

/// Sheets open on the root navigator, over the App's own routes: from a tab
/// a sheet covers the navigation bar, whose taps reach the sheet's barrier,
/// and what the sheet does next (a choice for the tab, a screen pushed over
/// it, a message) still happens where the member is.
void registerSheetWidgetChecks() {
  Future<void> openTab(WidgetTester tester, String label, Type tab) async {
    await _pumpUntilFound(tester, _tabLabel(label));
    await tester.tap(_tabLabel(label));
    await _pumpUntilFound(tester, find.byType(tab));
    await tester.pumpAndSettle();
  }

  testWidgets('a sheet opened from a tab covers the navigation bar and '
      'hands its choice to the tab', (tester) async {
    final harness = await _localizedApp(locale: const Locale('en'));
    addTearDown(harness.close);
    await tester.pumpWidget(harness.widget);
    await openTab(tester, 'Sermons', SermonsTab);

    await tester.tap(find.byTooltip('Choose date range'));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsOneWidget);
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);

    // A tap where the bar is lands on the sheet: the tab stays.
    await tester.tap(_tabLabel('Life'), warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(find.byType(LifeTab), findsNothing);

    await tester.tap(find.text('Jan'));
    await tester.pumpAndSettle();

    expect(find.byType(BottomSheet), findsNothing);
    expect(find.byType(NavigationBar).hitTestable(), findsOneWidget);
    expect(find.byTooltip('Back to recent sermons'), findsOneWidget);
  });

  testWidgets('a sheet from a tab pushes a screen over itself and is still '
      'there, over the bar, when the member comes back', (tester) async {
    final event = LifePost(
      id: 'sheet-event',
      type: LifePostType.event,
      title: 'Church picnic',
      body: 'Bring a friend.',
      meta: '',
      iconName: 'event',
      startsAt: DateTime.now().toUtc(),
      isRead: true,
      registrationEnabled: true,
      registrationCapacity: 40,
      registrationSummary: const EventRegistrationSummary(
        enabled: true,
        capacity: 40,
        registeredCount: 0,
        remainingCount: 40,
      ),
    );
    final harness = await _localizedApp(
      locale: const Locale('en'),
      providerOverrides: [
        lifeRepositoryProvider.overrideWithValue(
          _SingleLifePostRepository(event),
        ),
      ],
    );
    addTearDown(harness.close);
    await tester.pumpWidget(harness.widget);
    await openTab(tester, 'Life', LifeTab);
    final router = GoRouter.of(tester.element(find.byType(LifeTab)));

    await _scrollUntilFound(tester, find.text('Church picnic'));
    await tester.tap(find.text('Church picnic').hitTestable().first);
    await _pumpUntilFound(tester, find.byType(DraggableScrollableSheet));
    await tester.pumpAndSettle();
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);

    final signIn = find.descendant(
      of: find.byType(BottomSheet),
      matching: find.text('Sign in'),
    );
    await tester.ensureVisible(signIn);
    await tester.pumpAndSettle();
    await tester.tap(signIn);
    await tester.pumpAndSettle();
    expect(router.state.uri.path, AppRoutePaths.memberLoginEmail);

    router.pop();
    await tester.pumpAndSettle();
    expect(router.state.uri.path, AppRoutePaths.life);
    expect(find.byType(DraggableScrollableSheet), findsOneWidget);
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);
  });

  testWidgets('a form sheet from a tab stays above the keyboard and its '
      'message shows on the tab', (tester) async {
    tester.view.physicalSize = const Size(400, 800);
    tester.view.devicePixelRatio = 1;
    tester.view.padding = const FakeViewPadding(bottom: 34);
    tester.view.viewPadding = const FakeViewPadding(bottom: 34);
    addTearDown(tester.view.reset);
    final harness = await _localizedApp(
      locale: const Locale('en'),
      providerOverrides: [
        currentIdentityProvider.overrideWith(
          (ref) async => const CurrentIdentity(externalUserId: 'ext_test'),
        ),
      ],
    );
    addTearDown(harness.close);
    await tester.pumpWidget(harness.widget);
    await openTab(tester, 'Life', LifeTab);

    await _scrollUntilFound(tester, find.text("I'm new"));
    await tester.tap(find.text("I'm new").hitTestable().first);
    await tester.pumpAndSettle();
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);
    final send = find.widgetWithText(AppButton, 'Send to church team');
    await tester.ensureVisible(send);
    await tester.pumpAndSettle();
    expect(tester.getRect(send).bottom, lessThanOrEqualTo(800 - 34));

    // The keyboard covers the home indicator.
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    tester.view.padding = FakeViewPadding.zero;
    await tester.pumpAndSettle();
    final fields = find.descendant(
      of: find.byType(BottomSheet),
      matching: find.byType(TextField),
    );
    await tester.enterText(fields.at(0), 'Grace Visitor');
    await tester.enterText(fields.at(1), 'grace@example.com');
    await tester.ensureVisible(send);
    await tester.pumpAndSettle();
    expect(tester.getRect(send).bottom, lessThanOrEqualTo(800 - 300));

    await tester.tap(send);
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsNothing);
    expect(
      find.text('Thank you. We received your information.').hitTestable(),
      findsOneWidget,
    );
  });

  testWidgets('a sheet over a pushed screen closes before the screen opens '
      'the reader', (tester) async {
    final harness = await _localizedApp(locale: const Locale('en'));
    addTearDown(harness.close);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.byType(StudyTab));
    final router = GoRouter.of(tester.element(find.byType(StudyTab)));
    router.pushNamed(AppRouteNames.myReadingPlans);
    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Find plans'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Gospel of John in One Week').last);
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsOneWidget);
    await tester.tap(find.widgetWithText(AppButton, 'Read').first);
    await tester.pumpAndSettle();

    expect(find.byType(BottomSheet), findsNothing);
    expect(router.state.uri.path, startsWith('/study/book/jhn/'));
    router.pop();
    await tester.pumpAndSettle();
    expect(find.byType(MyReadingPlansPage), findsOneWidget);
    expect(find.byType(BottomSheet), findsNothing);
  });
}
