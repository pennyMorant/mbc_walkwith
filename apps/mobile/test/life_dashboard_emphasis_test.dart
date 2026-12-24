import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_support_widgets.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_tab_bar.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_view.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_hub_bento_cell.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_sunday_hero_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_colors.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'life_test_fakes.dart';

/// The Life screen emphasises one card, the weekly bulletin: the ministry
/// hub tiles are equal and the rest sits on the neutral card surface.
void main() {
  for (final brightness in Brightness.values) {
    testWidgets('every hub tile has the neutral card surface ($brightness)', (
      tester,
    ) async {
      await tester.pumpWidget(
        _dashboardApp(memberSession: lifeTestMember, brightness: brightness),
      );
      await tester.pumpAndSettle();
      final neutral = AppTheme.build(
        null,
        brightness,
      ).colorScheme.tintedCardColor;

      for (final title in ['Groups', 'Courses', 'Serving', 'Prayer']) {
        expect(_hubTileColor(tester, title), neutral, reason: title);
      }
    });

    testWidgets('the newcomer card is neutral and only the bulletin is '
        'emphasised ($brightness)', (tester) async {
      await tester.pumpWidget(
        _dashboardApp(
          heroPostAsync: AsyncData(_bulletin),
          brightness: brightness,
        ),
      );
      await tester.pumpAndSettle();
      final colorScheme = AppTheme.build(null, brightness).colorScheme;

      final newcomerCard = find.byType(LifeNewcomerActionCard);
      expect(
        tester
            .widget<Card>(
              find.descendant(of: newcomerCard, matching: find.byType(Card)),
            )
            .color,
        colorScheme.tintedCardColor,
      );
      // Its action stays the filled primary button.
      expect(
        find.descendant(of: newcomerCard, matching: find.byType(FilledButton)),
        findsOneWidget,
      );
      expect(
        tester
            .widget<Card>(
              find.descendant(
                of: find.byType(LifeSundayHeroCard),
                matching: find.byType(Card),
              ),
            )
            .color,
        colorScheme.secondaryContainer,
      );
    });
  }
}

final _bulletin = LifePost(
  id: 'bulletin',
  type: LifePostType.weeklyBulletin,
  title: 'Sunday worship',
  body: 'Worship at 10 AM.',
  meta: '',
  iconName: 'church',
  isRead: true,
  startsAt: DateTime.utc(2026, 12, 20, 18),
);

Color? _hubTileColor(WidgetTester tester, String title) {
  return tester
      .widget<Material>(
        find
            .descendant(
              of: find.widgetWithText(LifeHubBentoCell, title),
              matching: find.byType(Material),
            )
            .first,
      )
      .color;
}

Widget _dashboardApp({
  AsyncValue<LifePost?> heroPostAsync = const AsyncData(null),
  MemberSession? memberSession,
  Brightness brightness = Brightness.light,
  Locale locale = const Locale('en'),
  TextScaler textScaler = TextScaler.noScaling,
}) {
  return ProviderScope(
    child: MaterialApp(
      locale: locale,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, brightness),
      home: MediaQuery(
        data: MediaQueryData(textScaler: textScaler),
        child: Scaffold(
          body: LifeDashboardView(
            weekPostsAsync: const AsyncData([]),
            monthPostsAsync: const AsyncData([]),
            heroPostAsync: heroPostAsync,
            selectedTab: LifeDashboardTab.week,
            onTabChanged: (_) {},
            onRetryWeekPosts: () {},
            onRetryMonthPosts: () {},
            onRetryHero: () {},
            prayerEnabled: true,
            publicPrayerRequestsAsync: const AsyncData([]),
            memberPrayerRequestsAsync: const AsyncData([]),
            memberSession: memberSession,
            groupsAsync: const AsyncData([]),
            coursesAsync: const AsyncData([]),
            participation: null,
            careRequestsAsync: const AsyncData([]),
            memberSessionResolved: true,
          ),
        ),
      ),
    ),
  );
}
