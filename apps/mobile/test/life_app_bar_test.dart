import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/life_tab.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_week_range_label.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/utils/date_period.dart';
import 'package:mbc_walkwith/shared/widgets/period_picker_button.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// The Life app bar: the week's dates on the week tab, the month picker on
/// the events tab, and a check-in scan button that has a short label when
/// the title still fits.
void main() {
  group('week range', () {
    setUpAll(initializeDateFormatting);

    DatePeriod weekOf(int year, int month, int day) => DatePeriod.fromDate(
      mode: DatePeriodMode.week,
      date: DateTime(year, month, day),
    );

    const hans = Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hans');
    const hant = Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant');

    test('a week inside one month names the month once', () {
      final week = weekOf(2026, 12, 23);
      expect(lifeWeekRangeLabel(week, const Locale('en')), 'Dec 20–26');
      expect(lifeWeekRangeLabel(week, const Locale('es')), '20–26 dic');
      expect(lifeWeekRangeLabel(week, const Locale('zh')), '12月20日–26日');
      expect(lifeWeekRangeLabel(week, hans), '12月20日–26日');
      expect(lifeWeekRangeLabel(week, hant), '12月20日–26日');
    });

    test('a week across months and years names both months', () {
      final week = weekOf(2026, 12, 30);
      expect(lifeWeekRangeLabel(week, const Locale('en')), 'Dec 27 – Jan 2');
      expect(lifeWeekRangeLabel(week, const Locale('es')), '27 dic – 2 ene');
      expect(lifeWeekRangeLabel(week, const Locale('zh')), '12月27日–1月2日');
    });

    test('a daylight saving change keeps the last day', () {
      // US daylight saving starts on Sunday 8 March 2026.
      expect(
        lifeWeekRangeLabel(weekOf(2026, 3, 10), const Locale('en')),
        'Mar 8–14',
      );
    });
  });

  testWidgets('the week tab shows the dates of the week it loads', (
    tester,
  ) async {
    final repository = _RecordingLifeRepository();
    await _pumpLifeTab(tester, repository: repository);
    final week = DatePeriod.current(DatePeriodMode.week);

    expect(
      _inAppBar(find.text(lifeWeekRangeLabel(week, const Locale('en')))),
      findsOneWidget,
    );
    expect(_inAppBar(find.text('This week')), findsNothing);
    expect(_inAppBar(find.byType(PeriodPickerButton)), findsNothing);
    expect(
      repository.requests.where(
        (request) =>
            request.from == week.queryFrom && request.to == week.queryTo,
      ),
      isNotEmpty,
    );
  });

  testWidgets('the events tab shows the month picker instead', (tester) async {
    await _pumpLifeTab(tester);
    final week = DatePeriod.current(DatePeriodMode.week);

    await tester.tap(find.text('Events'));
    await tester.pumpAndSettle();

    expect(_inAppBar(find.byType(PeriodPickerButton)), findsOneWidget);
    expect(
      _inAppBar(find.text(lifeWeekRangeLabel(week, const Locale('en')))),
      findsNothing,
    );
  });

  testWidgets('the labelled check-in button opens the scanner', (tester) async {
    await _pumpLifeTab(tester);

    expect(_inAppBar(find.text('Check in')), findsOneWidget);
    expect(find.byTooltip('Scan onsite code'), findsOneWidget);

    await tester.tap(find.text('Check in'));
    await tester.pumpAndSettle();
    expect(find.text('Scanner'), findsOneWidget);
  });

  testWidgets('without room the check-in button is its icon and tooltip', (
    tester,
  ) async {
    await _pumpLifeTab(tester, size: const Size(320, 640), textScale: 2);

    expect(tester.takeException(), isNull);
    expect(find.text('Check in'), findsNothing);
    final scan = find.byTooltip('Scan onsite code');
    expect(scan, findsOneWidget);

    await tester.tap(scan);
    await tester.pumpAndSettle();
    expect(find.text('Scanner'), findsOneWidget);
  });

  // The label never costs the title: whenever it shows, the title is whole.
  for (final locale in const [Locale('en'), Locale('es'), Locale('zh')]) {
    for (final width in const [320.0, 360.0, 412.0]) {
      for (final scale in const [1.0, 1.3, 2.0]) {
        testWidgets('the app bar fits at ${width.toInt()} wide, $scale× '
            '(${locale.languageCode})', (tester) async {
          await _pumpLifeTab(
            tester,
            locale: locale,
            size: Size(width, 640),
            textScale: scale,
          );
          final l10n = lookupAppLocalizations(locale);

          expect(tester.takeException(), isNull);
          expect(find.byTooltip(l10n.eventCheckInScanAction), findsOneWidget);
          if (find.text(l10n.lifeCheckInAction).evaluate().isNotEmpty) {
            final title = tester.renderObject<RenderParagraph>(
              find.descendant(
                of: find.text(l10n.lifeTitle),
                matching: find.byType(RichText),
              ),
            );
            expect(title.didExceedMaxLines, isFalse);
          }
        });
      }
    }
  }

  testWidgets('a short title leaves room for the label on a small phone', (
    tester,
  ) async {
    await _pumpLifeTab(
      tester,
      locale: const Locale('zh'),
      size: const Size(412, 640),
    );

    expect(_inAppBar(find.text('签到')), findsOneWidget);
  });
}

Finder _inAppBar(Finder finder) =>
    find.descendant(of: find.byType(AppBar), matching: finder);

Future<void> _pumpLifeTab(
  WidgetTester tester, {
  LifeRepository? repository,
  Locale locale = const Locale('en'),
  Size size = const Size(800, 640),
  double textScale = 1,
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  final router = GoRouter(
    initialLocation: '/life',
    routes: [
      GoRoute(path: '/life', builder: (_, _) => const LifeTab()),
      GoRoute(
        path: AppRoutePaths.lifeCheckInScan,
        name: AppRouteNames.lifeCheckInScan,
        builder: (_, _) => const Scaffold(body: Text('Scanner')),
      ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        memberSessionOverride(null),
        externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
        appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
        lifeRepositoryProvider.overrideWithValue(
          repository ?? _RecordingLifeRepository(),
        ),
      ],
      child: MaterialApp.router(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(textScaler: TextScaler.linear(textScale)),
          child: child!,
        ),
        routerConfig: router,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

class _RecordingLifeRepository extends FakeLifeRepository {
  final requests = <LifePostListRequest>[];

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) {
    requests.add(request);
    return super.getLifePosts(session: session, request: request);
  }
}
