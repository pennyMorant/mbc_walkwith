part of 'widget_test.dart';

void _noop() {}

void registerLifeWidgetChecks() {
  testWidgets(
    'life category tabs use the selected month instead of this week',
    (tester) async {
      final weekOnlyPost = LifePost(
        id: 'week-only-event',
        type: LifePostType.event,
        title: 'Week-only event',
        body: 'This item belongs only to the natural week feed.',
        meta: '',
        iconName: 'event',
      );
      final monthPost = LifePost(
        id: 'month-event',
        type: LifePostType.event,
        title: 'Monthly event',
        body: 'This item belongs to the selected month feed.',
        meta: '',
        iconName: 'event',
      );

      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: Scaffold(
            body: LifeDashboardView(
              weekPostsAsync: AsyncData([weekOnlyPost]),
              monthPostsAsync: AsyncData([monthPost]),
              heroPostAsync: const AsyncData(null),
              selectedTab: LifeDashboardTab.events,
              onTabChanged: (_) {},
              onRetryWeekPosts: _noop,
              onRetryMonthPosts: _noop,
              onRetryHero: _noop,
              prayerEnabled: false,
              publicPrayerRequestsAsync: const AsyncData([]),
              memberPrayerRequestsAsync: const AsyncData([]),
              memberSession: null,
              groupsAsync: const AsyncData([]),
              coursesAsync: const AsyncData([]),
              participation: null,
              careRequestsAsync: const AsyncData([]),
              memberSessionResolved: true,
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('Monthly event'), findsOneWidget);
      expect(find.text('Week-only event'), findsNothing);
    },
  );

  testWidgets('life Sunday hero supports Spanish and larger text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          locale: const Locale('es'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(1.3)),
            child: child!,
          ),
          home: Scaffold(
            body: SingleChildScrollView(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: LifeSundayHeroCard(
                  post: LifePost(
                    id: 'spanish-weekly-bulletin',
                    type: LifePostType.weeklyBulletin,
                    title: 'Información del culto dominical de esta semana',
                    body: 'Noticias, próximos pasos y anuncios para toda la iglesia.',
                    meta: '',
                    iconName: 'church',
                    startsAt: DateTime.utc(2026, 10, 25, 17),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Ver detalles'), findsOneWidget);
    expect(find.byIcon(Icons.schedule_outlined), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('opens life post detail sheet by default', (tester) async {
    await tester.pumpWidget(_lifeDetailPresentationApp());

    await tester.tap(find.text('Open detail'));
    await _pumpUntilFound(tester, find.byType(DraggableScrollableSheet));
    await _pumpUntilFound(tester, find.text('本周主日崇拜'));

    expect(find.byType(DraggableScrollableSheet), findsOneWidget);
    expect(find.byIcon(Icons.arrow_back_rounded), findsNothing);
    expect(find.text('本周主日崇拜'), findsWidgets);
    expect(find.textContaining('儿童主日学同步进行'), findsWidgets);
  });

  testWidgets('can open life post detail as a route when configured', (
    tester,
  ) async {
    await tester.pumpWidget(
      _lifeDetailPresentationApp(mode: LifePostDetailPresentationMode.page),
    );

    await tester.tap(find.text('Open detail'));
    await _pumpUntilFound(tester, find.byIcon(Icons.arrow_back_rounded));

    expect(find.byType(DraggableScrollableSheet), findsNothing);
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);
    expect(find.text('本周主日崇拜'), findsWidgets);
    expect(find.textContaining('儿童主日学同步进行'), findsWidgets);
  });

  testWidgets('life post detail shows a fallback when body is empty', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          lifeRepositoryProvider.overrideWithValue(
            _SingleLifePostRepository(
              LifePost(
                id: 'life-empty-body',
                type: LifePostType.announcement,
                title: '临时通知',
                body: '',
                meta: '',
                iconName: 'event',
                startsAt: DateTime.utc(2026, 6, 7, 17),
                visibility: VisibilityLevel.members,
              ),
            ),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('zh'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const LifePostDetailPage(postId: 'life-empty-body'),
        ),
      ),
    );

    await _pumpUntilFound(tester, find.text('临时通知'));

    expect(find.text('详细内容会稍后补充。'), findsOneWidget);
    expect(find.textContaining('2026'), findsOneWidget);
  });

  testWidgets('life post card renders admin uploaded post metadata', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('zh'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: Scaffold(
          body: SingleChildScrollView(
            child: LifePostCard(
              post: LifePost(
                id: 'life-summer-meal',
                type: LifePostType.fellowship,
                title: '夏季爱宴报名',
                body: '管理员发布的活动说明和报名提醒。',
                meta: '',
                iconName: 'meal',
                // Local, as the DTO hands event times to the domain.
                startsAt: DateTime(2026, 5, 30, 2, 30),
                endsAt: DateTime(2026, 5, 30, 4),
                visibility: VisibilityLevel.members,
                imageUrl: 'https://example.com/life.jpg',
                sort: 100,
                ctaLabel: '报名参加',
                ctaUrl: 'https://example.com/register',
              ),
            ),
          ),
        ),
      ),
    );

    expect(find.text('团契'), findsOneWidget);
    expect(find.text('夏季爱宴报名'), findsWidgets);
    expect(find.byIcon(Icons.push_pin_outlined), findsNothing);
    expect(find.widgetWithText(FilledButton, '报名参加'), findsNothing);
    expect(find.text('会众可见'), findsOneWidget);
    expect(find.textContaining('02:30-04:00'), findsOneWidget);
    expect(find.byType(LifePostImage), findsOneWidget);
    expect(find.byType(Image), findsOneWidget);
  });

  testWidgets('life activity image keeps its frame when media is unavailable', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: SizedBox(
          width: 320,
          child: LifePostImage(
            post: LifePost(
              id: 'activity-without-media',
              type: LifePostType.event,
              title: 'Church picnic',
              body: 'Body',
              meta: '',
              iconName: 'custom',
            ),
          ),
        ),
      ),
    );

    final frame = tester.widget<AspectRatio>(find.byType(AspectRatio));
    expect(frame.aspectRatio, 16 / 9);
    expect(find.byIcon(Icons.event_outlined), findsOneWidget);
  });

  testWidgets('life tab surfaces member event registrations', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          lifeRepositoryProvider.overrideWithValue(
            _SingleLifePostRepository(
              LifePost(
                id: 'registered-retreat',
                type: LifePostType.event,
                title: '退修会报名',
                body: '周末退修会交通与餐食安排。',
                meta: '',
                iconName: 'event',
                startsAt: DateTime.utc(2026, 6, 26, 16),
                registrationEnabled: true,
                registrationCapacity: 40,
                registrationMaxPartySize: 5,
                registrationSummary: const EventRegistrationSummary(
                  enabled: true,
                  capacity: 40,
                  registeredCount: 12,
                  remainingCount: 28,
                  myRegistrationStatus: EventRegistrationStatus.confirmed,
                  myPartySize: 3,
                  myNote: '需要儿童餐',
                ),
              ),
              extraPosts: [
                LifePost(
                  id: 'life-sunday-hero',
                  type: LifePostType.sunday,
                  title: '本周主日崇拜',
                  body: '主日崇拜安排。',
                  meta: '周日 10:00 AM',
                  iconName: 'church',
                  startsAt: DateTime.utc(2026, 6, 21, 17),
                ),
              ],
            ),
          ),
          memberSessionOverride(
            const MemberSession(
              accessToken: 'member-token',
              member: MemberProfile(
                id: 'member-1',
                email: 'member@example.com',
                displayName: 'Member',
                roles: [],
                appLocale: 'zh',
                fellowshipGroupId: null,
                notificationSettings: MemberNotificationSettings.defaults,
              ),
            ),
          ),
          appSettingsProvider.overrideWith(
            (ref) async => const AppSettings(
              churchName: 'MBC WalkWith',
              defaultLocale: 'zh',
              prayerEnabled: false,
              givingEnabled: false,
            ),
          ),
          publicPrayerRequestsProvider.overrideWith((ref) async => const []),
          memberPrayerRequestsProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const []),
          ),
          ministryGroupsProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const []),
          ),
          coursesProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const []),
          ),
          servingAssignmentsProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const []),
          ),
          careRequestsProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const []),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('zh'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const LifeTab(),
        ),
      ),
    );

    // The Sunday hero and ministry hub sit above the weekly feed, so bring
    // the registered event into view before checking its summary.
    await _pumpUntilFound(tester, find.text('本周主日崇拜'));
    await tester.scrollUntilVisible(
      find.text('退修会报名'),
      200,
      scrollable: find.byType(Scrollable).first,
    );

    expect(find.text('退修会报名'), findsWidgets);
    expect(find.textContaining('3 人'), findsOneWidget);
    expect(find.textContaining('需要儿童餐'), findsOneWidget);
  });

  testWidgets('life event registration uses localized backend error codes', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          lifeRepositoryProvider.overrideWithValue(
            _SingleLifePostRepository(
              LifePost(
                id: 'locked-registration',
                type: LifePostType.event,
                title: '已签到活动',
                body: '报名已经签到。',
                meta: '',
                iconName: 'event',
                startsAt: DateTime.utc(2026, 8, 1, 16),
                registrationEnabled: true,
                registrationCapacity: 20,
                registrationSummary: const EventRegistrationSummary(
                  enabled: true,
                  capacity: 20,
                  registeredCount: 1,
                  remainingCount: 19,
                  myRegistrationStatus: EventRegistrationStatus.confirmed,
                  myPartySize: 1,
                ),
              ),
              updateError: const ApiError(
                message: 'Checked-in registrations cannot be edited.',
                code: 'check_in_not_allowed',
                statusCode: 409,
              ),
            ),
          ),
          memberSessionOverride(
            const MemberSession(
              accessToken: 'member-token',
              member: MemberProfile(
                id: 'member-1',
                email: 'member@example.com',
                displayName: 'Member',
                roles: [],
                appLocale: 'zh',
                fellowshipGroupId: null,
                notificationSettings: MemberNotificationSettings.defaults,
              ),
            ),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('zh'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const LifePostDetailPage(postId: 'locked-registration'),
        ),
      ),
    );

    await _pumpUntilFound(tester, find.text('保存修改'));
    await tester.tap(find.widgetWithText(FilledButton, '保存修改'));
    await tester.pumpAndSettle();

    expect(find.text('已签到的报名只能由同工修改。'), findsOneWidget);
  });
}
