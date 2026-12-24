import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:mbc_walkwith/app/app_router.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/app/walk_with_app.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
import 'package:mbc_walkwith/core/platform/local_notifications.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_tts_state.dart';
import 'package:mbc_walkwith/features/care/application/care_requests_provider.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/giving/presentation/giving_history_page.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_presentation.dart';
import 'package:mbc_walkwith/features/life/presentation/life_tab.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_tab_bar.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_view.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_post_card.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_post_image.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_sunday_hero_card.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_request_providers.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/mock_sermon_data.dart'
    as mock_sermons;
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_checkin_sync.dart';
import 'package:mbc_walkwith/features/bible/application/tts/bible_reader_tts_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/data/sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/presentation/sermon_detail_page.dart';
import 'package:mbc_walkwith/features/sermons/presentation/sermons_tab.dart';
import 'package:mbc_walkwith/features/sermons/presentation/widgets/sermon_player_panel.dart';
import 'package:mbc_walkwith/features/notifications/data/push_banner_payload.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/presentation/notification_center_page.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_reminder_service.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/bible/data/reader_settings_repository.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_reading_source.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan_session.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/my_reading_plans_page.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/reading_plan_reader_route.dart';
import 'package:mbc_walkwith/features/study/presentation/study_tab.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_verse_list.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/reader_settings_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/utils/date_period.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/shared/widgets/filled_text_field.dart';
import 'package:mbc_walkwith/theme/app_colors.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'bible_translation_fixtures.dart';
import 'local_notifications_test_support.dart';
import 'member_session_test_support.dart';
import 'notification_permission_test_support.dart';
import 'test_database.dart';
import 'widget_test_fakes_study.dart';

part 'widget_test_harness.dart';
part 'widget_sermon_checks.dart';
part 'widget_life_checks.dart';
part 'widget_member_auth_checks.dart';
part 'widget_reminder_checks.dart';
part 'widget_checkin_sync_checks.dart';
part 'widget_reading_source_checks.dart';
part 'widget_route_checks.dart';
part 'widget_notification_open_checks.dart';
part 'widget_locale_change_checks.dart';

void main() {
  registerLifeWidgetChecks();
  registerMemberAuthWidgetChecks();
  registerSermonWidgetChecks();
  registerReminderWidgetChecks();
  registerCheckinSyncWidgetChecks();
  registerReadingSourceWidgetChecks();
  registerRouteWidgetChecks();
  registerNotificationOpenWidgetChecks();
  registerLocaleChangeWidgetChecks();

  testWidgets('shows the core tabs in default locale', (tester) async {
    final harness = await _testApp();
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));

    expect(find.text('Study'), findsOneWidget);
    expect(find.text('Sermons'), findsOneWidget);
    expect(find.text('Life'), findsOneWidget);
    expect(find.text('Mine'), findsOneWidget);
    expect(find.text('Bible'), findsWidgets);
  });

  testWidgets('navigates to sermons and life tabs', (tester) async {
    final harness = await _testApp();
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));

    await tester.tap(find.byIcon(Icons.graphic_eq_outlined));
    await _pumpUntilFound(tester, find.text('Sermons'));
    expect(find.text('Sermons'), findsWidgets);

    await tester.tap(find.byIcon(Icons.volunteer_activism_outlined));
    await _pumpUntilFound(tester, find.text('Church Life'));
    expect(find.text('Church Life'), findsWidgets);
    await tester.pumpAndSettle();
  });

  testWidgets('main navigation gives haptic feedback only when tabs change', (
    tester,
  ) async {
    final hapticCalls = <MethodCall>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async {
        if (call.method == 'HapticFeedback.vibrate') {
          hapticCalls.add(call);
        }
        return null;
      },
    );
    addTearDown(
      () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        null,
      ),
    );
    final harness = await _testApp();
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));

    await tester.tap(find.byIcon(Icons.graphic_eq_outlined));
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    expect(hapticCalls, hasLength(1));
    expect(hapticCalls.single.arguments, 'HapticFeedbackType.selectionClick');

    await tester.tap(find.byIcon(Icons.graphic_eq));
    await tester.pump();
    expect(hapticCalls, hasLength(1));

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('supports Simplified Chinese locale', (tester) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('读经'));

    expect(find.text('读经'), findsNWidgets(2));
    expect(find.text('讲道'), findsOneWidget);
    expect(find.text('生活'), findsOneWidget);
    expect(find.text('我的'), findsOneWidget);
  });

  testWidgets('main navigation fits Spanish labels with larger text', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(320, 640));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final harness = await _localizedApp(
      locale: const Locale('es'),
      textScaler: const TextScaler.linear(1.3),
    );
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Estudio'));

    expect(find.text('Estudio'), findsOneWidget);
    expect(find.text('Sermones'), findsOneWidget);
    expect(find.text('Vida'), findsOneWidget);
    expect(find.text('Mi perfil'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('supports Traditional Chinese Bible text', (tester) async {
    final harness = await _localizedApp(
      locale: const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
    );
    addTearDown(harness.close);
    await tester.runAsync(
      () => harness.seedBible(verseTranslationIds: const ['cuvt']),
    );

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('讀經'));

    await _openBookChapterSheet(
      tester,
      loadedLabel: '新約',
      bookName: '羅馬書',
      chapterCountLabel: '16 章',
    );
    await _tapChapterButton(tester, '8');

    await _pumpUntilFound(tester, find.textContaining('如今，那些在基督耶穌裏的就不定罪了'));
    expect(find.text('羅馬書 8'), findsWidgets);
  });

  testWidgets('opens Bible reader from Romans chapter picker', (tester) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);
    await tester.runAsync(
      () => harness.seedBible(verseTranslationIds: const ['cuvs']),
    );

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('读经'));

    expect(find.text('读经'), findsWidgets);
    await _openBookChapterSheet(
      tester,
      loadedLabel: '新约',
      bookName: '罗马书',
      chapterCountLabel: '16 章',
    );
    expect(
      find.descendant(
        of: find.byType(BottomSheet),
        matching: find.text('16 章'),
      ),
      findsOneWidget,
    );

    final sheet = tester.widget<BottomSheet>(find.byType(BottomSheet));
    final sheetContext = tester.element(find.byType(BottomSheet));
    final colorScheme = Theme.of(sheetContext).colorScheme;
    final firstChapterButton = tester.widget<AppButton>(
      find.widgetWithText(AppButton, '1'),
    );
    expect(sheet.backgroundColor, colorScheme.surface);
    expect(firstChapterButton.backgroundColor, colorScheme.tintedCardColor);
    expect(firstChapterButton.backgroundColor, isNot(sheet.backgroundColor));

    await _tapChapterButton(tester, '8');
    await _pumpUntilFound(tester, find.textContaining('如今，那些在基督耶稣里的就不定罪了'));
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);
    expect(find.text('罗马书 8'), findsWidgets);
    expect(find.textContaining('如今，那些在基督耶稣里的就不定罪了'), findsOneWidget);
    await _scrollUntilFound(tester, find.textContaining('我们晓得万事都互相效力'));
    expect(find.textContaining('我们晓得万事都互相效力'), findsOneWidget);
  });

  testWidgets('tapping a Bible verse opens the verse tools bottom sheet', (
    tester,
  ) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);
    await tester.runAsync(
      () => harness.seedBible(verseTranslationIds: const ['cuvs']),
    );

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('读经'));
    await _openBookChapterSheet(
      tester,
      loadedLabel: '新约',
      bookName: '罗马书',
      chapterCountLabel: '16 章',
    );
    await _tapChapterButton(tester, '8');

    final verse = find.textContaining('如今，那些在基督耶稣里的就不定罪了');
    await _pumpUntilFound(tester, verse);
    await tester.tap(verse);
    await _pumpUntilFound(tester, find.text('我的笔记'));

    expect(find.byType(BottomSheet), findsOneWidget);
    expect(find.text('我的笔记'), findsOneWidget);
    expect(find.text('教会心得'), findsOneWidget);
  });

  testWidgets('Bible reader exposes TTS controls without starting playback', (
    tester,
  ) async {
    final harness = await _localizedApp(
      locale: const Locale('zh'),
      sharedPreferencesValues: const {'reader_tts_rate': 0.62},
    );
    addTearDown(harness.close);
    await tester.runAsync(
      () => harness.seedBible(verseTranslationIds: const ['cuvs']),
    );

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('读经'));

    await _openBookChapterSheet(
      tester,
      loadedLabel: '新约',
      bookName: '罗马书',
      chapterCountLabel: '16 章',
    );
    await _tapChapterButton(tester, '8');
    await _pumpUntilFound(tester, find.text('朗读圣经'));

    final initialRate = tester.widget<Slider>(find.byType(Slider)).value;
    expect(initialRate, 0.62);
    expect(find.byTooltip('朗读'), findsOneWidget);
    expect(find.byTooltip('上一节'), findsOneWidget);
    expect(find.byTooltip('下一节'), findsOneWidget);
    expect(find.byTooltip('停止朗读'), findsOneWidget);
    expect(
      tester
          .widget<IconButton>(
            find.widgetWithIcon(IconButton, Icons.skip_previous),
          )
          .onPressed,
      isNull,
    );
    expect(
      tester
          .widget<IconButton>(find.widgetWithIcon(IconButton, Icons.skip_next))
          .onPressed,
      isNull,
    );
    expect(
      tester
          .widget<IconButton>(find.widgetWithIcon(IconButton, Icons.stop))
          .onPressed,
      isNull,
    );

    await tester.drag(find.byType(Slider), const Offset(-160, 0));
    await tester.pumpAndSettle();
    final updatedRate = tester.widget<Slider>(find.byType(Slider)).value;
    expect(updatedRate, lessThan(initialRate));
    expect(harness.sharedPreferences.getDouble('reader_tts_rate'), updatedRate);
  });

  testWidgets('searches Bible text and opens the selected verse', (
    tester,
  ) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);
    await tester.runAsync(
      () => harness.seedBible(verseTranslationIds: const ['cuvs']),
    );

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('读经'));

    // Search is a quick tile on the Study home rather than an app bar icon.
    await _pumpUntilFound(tester, find.byKey(const ValueKey('study-content')));
    await _scrollUntilFound(tester, find.text('搜索经文'));
    await tester.tap(find.text('搜索经文').hitTestable().first);
    await _pumpUntilFound(tester, find.byType(TextField));
    expect(find.text('搜索经文'), findsWidgets);

    await tester.enterText(find.byType(TextField), '万事互相效力');
    await tester.pump(const Duration(milliseconds: 320));
    await _pumpUntilFound(tester, find.text('罗马书 8:28'));

    await tester.tap(find.text('罗马书 8:28'));
    await _pumpUntilFound(
      tester,
      find.textContaining('我们晓得万事都互相效力').hitTestable(),
    );

    expect(find.byType(NavigationBar).hitTestable(), findsNothing);
    expect(find.textContaining('我们晓得万事都互相效力').hitTestable(), findsOneWidget);
  });

  testWidgets('reader verse picker scrolls to selected verse', (tester) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);
    await tester.runAsync(
      () => harness.seedBible(verseTranslationIds: const ['cuvs']),
    );

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('读经'));

    await _openBookChapterSheet(
      tester,
      loadedLabel: '新约',
      bookName: '罗马书',
      chapterCountLabel: '16 章',
    );
    await _tapChapterButton(tester, '8');
    await _pumpUntilFound(tester, find.text('罗马书 8'));

    await tester.tap(find.byTooltip('选择经节'));
    await _pumpUntilFound(tester, find.text('选择经节'));
    expect(find.text('选择经节'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.widgetWithText(FilledButton, '28'),
      120,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.pump(const Duration(milliseconds: 240));
    await tester.tap(find.widgetWithText(FilledButton, '28'));
    await _pumpUntilFound(
      tester,
      find.textContaining('我们晓得万事都互相效力').hitTestable(),
    );

    expect(find.textContaining('我们晓得万事都互相效力').hitTestable(), findsOneWidget);
  });

  testWidgets('updates continue reading card after opening another chapter', (
    tester,
  ) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);
    await tester.runAsync(
      () => harness.seedBible(verseTranslationIds: const ['cuvs']),
    );

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('读经'));

    await _pumpUntilFound(tester, find.byKey(const ValueKey('study-content')));
    if (find.text('旧约').evaluate().isEmpty) {
      await _scrollUntilFound(tester, find.text('旧约'), maxDrags: 8);
    }
    await tester.tap(find.text('旧约').hitTestable().first);
    // The testament switch animates; book rows accept taps once it settles.
    await _pumpUntilFound(tester, find.text('创世记').hitTestable());
    await tester.tap(find.text('创世记').hitTestable().first);
    await _pumpUntilFound(
      tester,
      find.descendant(
        of: find.byType(BottomSheet),
        matching: find.text('50 章'),
      ),
    );
    await _tapChapterButton(tester, '1');
    await _pumpUntilFound(tester, find.textContaining('起初， 神创造天地'));
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);

    const restoredText = '有晚上，有早晨，是第四日';
    await _scrollUntilFound(tester, find.textContaining(restoredText));
    await tester.pump(const Duration(milliseconds: 400));

    await tester.tap(find.byIcon(Icons.arrow_back_rounded).first);
    await _scrollToTop(tester);
    final restoredCardTitle = find.descendant(
      of: find.byKey(const ValueKey('study-continue-reading')),
      matching: find.text('创世记 1'),
    );
    await _pumpUntilFound(tester, restoredCardTitle);

    expect(restoredCardTitle, findsOneWidget);

    await tester.ensureVisible(find.widgetWithText(FilledButton, '继续'));
    await tester.pump(const Duration(milliseconds: 240));
    await tester.tap(find.widgetWithText(FilledButton, '继续'));
    await _pumpUntilFound(tester, find.textContaining(restoredText));
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);
    expect(find.textContaining(restoredText), findsOneWidget);
  });

  testWidgets('reader settings slider updates its visible value', (
    tester,
  ) async {
    var changedScale = 1.0;
    final prefs = await _testSharedPreferences();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        child: MaterialApp(
          locale: const Locale('zh'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: ReaderSettingsSheet(
              readerScale: changedScale,
              onReaderScaleChanged: (value) {
                changedScale = value;
              },
            ),
          ),
        ),
      ),
    );

    final before = tester.widget<Slider>(find.byType(Slider)).value;
    await tester.drag(find.byType(Slider), const Offset(120, 0));
    await tester.pump();
    final after = tester.widget<Slider>(find.byType(Slider)).value;

    expect(after, greaterThan(before));
    expect(changedScale, after);
  });
}
