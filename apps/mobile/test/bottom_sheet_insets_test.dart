import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/lexicon_bottom_sheet.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/reader_settings_sheet.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_sheet.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/event_registration_card.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/presentation/sermon_filter_sheet.dart';
import 'package:mbc_walkwith/shared/widgets/app_bottom_sheet_scaffold.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// Sheets open on the root navigator and reach the bottom edge of the
/// screen, under the system's bottom bar and the keyboard: their content
/// keeps clear of both itself.
void main() {
  const screen = Size(400, 800);
  // The tallest system bar at the bottom: Android's navigation buttons. An
  // iPhone's home indicator is 34 high.
  const systemBar = 48.0;

  void setScreen(WidgetTester tester) {
    tester.view.physicalSize = screen;
    tester.view.devicePixelRatio = 1;
    tester.view.padding = const FakeViewPadding(bottom: systemBar);
    tester.view.viewPadding = const FakeViewPadding(bottom: systemBar);
    addTearDown(tester.view.reset);
  }

  /// The keyboard as the system reports it: it covers the system bar,
  /// which then pads nothing.
  void openKeyboard(WidgetTester tester, double height) {
    tester.view.viewInsets = FakeViewPadding(bottom: height);
    tester.view.padding = FakeViewPadding.zero;
  }

  /// The detail sheet of an event whose text is longer than the sheet.
  Future<void> openLifePost(WidgetTester tester) async {
    final event = lifeEventPost();
    final longEvent = LifePost(
      id: event.id,
      type: event.type,
      title: event.title,
      body: 'Bring a friend and a dish to share. ' * 60,
      meta: event.meta,
      iconName: event.iconName,
      startsAt: event.startsAt,
      isRead: true,
      registrationEnabled: true,
      registrationCapacity: event.registrationCapacity,
      registrationSummary: event.registrationSummary,
    );
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(
            FakeLifeRepository(posts: [longEvent]),
          ),
        ],
        home: Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: TextButton(
                onPressed: () =>
                    LifePostDetailSheet.show(context, postId: 'event-1'),
                child: const Text('Open sheet'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open sheet'));
    await tester.pumpAndSettle();
  }

  for (final (name, sheet) in [
    (
      'reader settings',
      ReaderSettingsSheet(readerScale: 1, onReaderScaleChanged: (_) {}),
    ),
    (
      'lexicon',
      const LexiconBottomSheet(
        verse: BibleVerse(id: 'rom.8.28', number: 28, text: 'All things'),
      ),
    ),
  ]) {
    testWidgets('the $name sheet keeps its content clear of the system bar', (
      tester,
    ) async {
      setScreen(tester);
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      await tester.pumpWidget(
        lifeTestApp(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
          home: Scaffold(
            body: Builder(
              builder: (context) => Center(
                child: TextButton(
                  onPressed: () => showAppBottomSheet<void>(
                    context: context,
                    builder: (_) => sheet,
                  ),
                  child: const Text('Open sheet'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open sheet'));
      await tester.pumpAndSettle();

      final content = find
          .descendant(of: find.byWidget(sheet), matching: find.byType(Column))
          .first;
      expect(
        tester.getRect(content).bottom,
        lessThanOrEqualTo(screen.height - systemBar),
      );
    });
  }

  testWidgets('the sermon filter actions keep clear of the system bar', (
    tester,
  ) async {
    setScreen(tester);
    await tester.pumpWidget(
      lifeTestApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: TextButton(
                onPressed: () => showSermonFilterSheet(
                  context,
                  facets: const SermonDiscoveryFacets(speakers: ['Pastor']),
                  initialSelection: const SermonFilterSelection(),
                ),
                child: const Text('Open sheet'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open sheet'));
    await tester.pumpAndSettle();

    final apply = find.widgetWithText(AppButton, 'Apply');
    expect(
      tester.getRect(apply).bottom,
      lessThanOrEqualTo(screen.height - systemBar),
    );
  });

  testWidgets('the end of a Life post scrolls clear of the system bar', (
    tester,
  ) async {
    setScreen(tester);
    await openLifePost(tester);

    // Up to the sheet's full height, then to the end of the post.
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -400));
    await tester.pumpAndSettle();
    final post = tester.state<ScrollableState>(
      find
          .descendant(
            of: find.byType(CustomScrollView),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    post.position.jumpTo(post.position.maxScrollExtent);
    await tester.pumpAndSettle();

    expect(
      tester.getRect(find.byType(EventRegistrationCard)).bottom,
      lessThanOrEqualTo(screen.height - systemBar),
    );
  });

  testWidgets('a Life post sheet rises above a keyboard that opens while it '
      'shows', (tester) async {
    setScreen(tester);
    await openLifePost(tester);

    openKeyboard(tester, 300);
    await tester.pumpAndSettle();

    expect(
      tester.getRect(find.byType(DraggableScrollableSheet)).bottom,
      lessThanOrEqualTo(screen.height - 300),
    );
  });
}
