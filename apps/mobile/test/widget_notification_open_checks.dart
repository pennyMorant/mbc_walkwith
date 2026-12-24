part of 'widget_test.dart';

/// Tapping a local notification opens its screen without Firebase (the
/// test App has no Firebase configuration), also when the tap launched the
/// App.
void registerNotificationOpenWidgetChecks() {
  Future<FakeLocalNotificationsPlugin> startApp(
    WidgetTester tester, {
    String? launchPayload,
    Map<String, Object> sharedPreferencesValues = const {},
  }) async {
    final plugin = FakeLocalNotificationsPlugin(launchPayload: launchPayload);
    final harness = await _testApp(
      sharedPreferencesValues: sharedPreferencesValues,
      providerOverrides: [
        localNotificationsProvider.overrideWithValue(
          LocalNotifications(plugin: plugin),
        ),
      ],
    );
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, _tabLabel('Bible'));
    return plugin;
  }

  testWidgets('a tap on the reading plan reminder opens my reading plans', (
    tester,
  ) async {
    final plugin = await startApp(tester);
    expect(find.byType(MyReadingPlansPage), findsNothing);

    plugin.tap(AppRoutePaths.myReadingPlans);
    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
  });

  testWidgets('a tap for the screen shown now does not open a copy', (
    tester,
  ) async {
    final plugin = await startApp(tester);
    plugin.tap(AppRoutePaths.myReadingPlans);
    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
    await tester.pumpAndSettle();

    plugin.tap(AppRoutePaths.myReadingPlans);
    await tester.pumpAndSettle();

    expect(
      find.byType(MyReadingPlansPage, skipOffstage: false),
      findsOneWidget,
    );
  });

  testWidgets('a reminder tap that launched the App opens my reading plans', (
    tester,
  ) async {
    await startApp(tester, launchPayload: AppRoutePaths.myReadingPlans);

    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
  });

  testWidgets('a tap that names a screen notifications may not open goes '
      'to the first tab', (tester) async {
    final plugin = await startApp(tester);
    await tester.tap(find.byIcon(Icons.graphic_eq_outlined));
    await _pumpUntilFound(tester, find.byType(SermonsTab));
    await tester.pumpAndSettle();
    final router = GoRouter.of(tester.element(find.byType(SermonsTab)));
    expect(find.byType(StudyTab), findsNothing);

    plugin.tap(AppRoutePaths.givingHistory);
    await tester.pumpAndSettle();

    expect(find.byType(GivingHistoryPage), findsNothing);
    expect(find.byType(StudyTab), findsOneWidget);
    expect(router.state.uri.path, AppRoutePaths.study);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a tap that opens a screen keeps an open sheet to come back '
      'to, and one that opens a tab closes it', (tester) async {
    final plugin = await startApp(tester);
    await tester.tap(_tabLabel('Sermons'));
    await _pumpUntilFound(tester, find.byTooltip('Choose date range'));
    await tester.pump(const Duration(seconds: 1));
    final router = GoRouter.of(tester.element(find.byType(SermonsTab)));
    await tester.tap(find.byTooltip('Choose date range'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(BottomSheet), findsOneWidget);

    plugin.tap(AppRoutePaths.myReadingPlans);
    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
    router.pop();
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(BottomSheet), findsOneWidget);

    // The tab the sheet came from is left; the sheet does not follow.
    plugin.tap(AppRoutePaths.life);
    await _pumpUntilFound(tester, find.byType(LifeTab));
    // The sheet's exit transition.
    await tester.pump(const Duration(seconds: 1));

    expect(find.byType(BottomSheet), findsNothing);
    expect(find.byType(NavigationBar).hitTestable(), findsOneWidget);
  });

  testWidgets('a tap on a push shown while the App was open that names no '
      'screen marks it read and leaves the screen as it is', (tester) async {
    final plugin = await startApp(
      tester,
      sharedPreferencesValues: {
        'push_notification_inbox_items_v2': [
          jsonEncode({
            'id': 'banner-push',
            'type': 'sermon_published',
            'title': 'New sermon',
            'body': 'A synthetic sermon without an id.',
            'receivedAt': '2026-07-14T12:00:00.000Z',
            'data': {'type': 'sermon_published'},
            'accountKey': 'guest',
          }),
        ],
      },
    );
    plugin.tap(AppRoutePaths.myReadingPlans);
    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
    await tester.pumpAndSettle();
    final router = GoRouter.of(tester.element(find.byType(MyReadingPlansPage)));

    plugin.tap(
      const PushBannerPayload(
        kept: (accountKey: 'guest', itemId: 'banner-push'),
      ).encode(),
    );
    await tester.pumpAndSettle();

    expect(find.byType(MyReadingPlansPage), findsOneWidget);
    expect(router.state.uri.path, AppRoutePaths.myReadingPlans);
    expect(router.canPop(), isTrue);
    final preferences = await SharedPreferences.getInstance();
    final kept = jsonDecode(
      preferences.getStringList('push_notification_inbox_items_v2')!.single,
    );
    expect((kept as Map)['readAt'], isNotNull);
  });

  group('a tap on an inbox item', () {
    Future<GoRouter> openInboxFromMine(
      WidgetTester tester,
      Map<String, Object?> push,
    ) async {
      final harness = await _testApp(
        sharedPreferencesValues: {
          'push_notification_inbox_items_v2': [
            jsonEncode({...push, 'accountKey': 'guest'}),
          ],
        },
        providerOverrides: [
          localNotificationsProvider.overrideWithValue(
            LocalNotifications(plugin: FakeLocalNotificationsPlugin()),
          ),
        ],
      );
      addTearDown(harness.close);
      await tester.runAsync(harness.seedBible);
      await tester.pumpWidget(harness.widget);
      await _pumpUntilFound(tester, find.text('Mine'));
      await tester.tap(find.text('Mine'));
      final inboxEntry = find.text('Recent notifications').hitTestable();
      await _pumpUntilFound(tester, inboxEntry);
      await tester.tap(inboxEntry.first);
      await _pumpUntilFound(tester, find.text(push['title']! as String));
      return GoRouter.of(tester.element(find.byType(NotificationCenterPage)));
    }

    testWidgets('a prayer update opens the Life tab', (tester) async {
      final router = await openInboxFromMine(tester, {
        'id': 'inbox-prayer',
        'type': 'prayer_update_published',
        'title': 'Prayer update',
        'body': 'A synthetic prayer update.',
        'route': '/life',
        'receivedAt': '2026-07-14T12:00:00.000Z',
        'data': {'type': 'prayer_update_published'},
      });

      await tester.tap(find.text('Prayer update'));
      await _pumpUntilFound(tester, find.byType(LifeTab));
      // The inbox's exit transition.
      await tester.pump(const Duration(seconds: 1));

      expect(tester.takeException(), isNull);
      expect(router.state.uri.path, AppRoutePaths.life);
      expect(find.byType(NotificationCenterPage), findsNothing);
    });

    testWidgets('a sermon opens over the inbox', (tester) async {
      final sermonId = mock_sermons.sermons.first.id;
      final router = await openInboxFromMine(tester, {
        'id': 'inbox-sermon',
        'type': 'sermon_published',
        'title': 'New sermon',
        'body': 'A synthetic sermon.',
        'route': '/sermons',
        'receivedAt': '2026-07-14T12:00:00.000Z',
        'data': {'type': 'sermon_published', 'sermonId': sermonId},
      });

      await tester.tap(find.text('New sermon'));
      await _pumpUntilFound(tester, find.byType(SermonDetailPage));

      expect(tester.takeException(), isNull);
      expect(router.state.uri.path, '/sermons/$sermonId');
      // Back returns to the inbox.
      expect(router.canPop(), isTrue);
    });

    testWidgets('one whose screen a notification may not open is marked read '
        'and leaves the inbox as it is', (tester) async {
      final router = await openInboxFromMine(tester, {
        'id': 'inbox-odd-sermon',
        'type': 'sermon_published',
        'title': 'Odd sermon',
        'body': 'A synthetic sermon whose id is no screen.',
        'receivedAt': '2026-07-14T12:00:00.000Z',
        'data': {'type': 'sermon_published', 'sermonId': '..'},
      });
      final inboxPath = router.state.uri.path;

      await tester.tap(find.text('Odd sermon'));
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.byType(NotificationCenterPage), findsOneWidget);
      expect(find.byType(StudyTab), findsNothing);
      expect(router.state.uri.path, inboxPath);
      final preferences = await SharedPreferences.getInstance();
      final kept = jsonDecode(
        preferences.getStringList('push_notification_inbox_items_v2')!.single,
      );
      expect((kept as Map)['readAt'], isNotNull);
    });
  });
}
