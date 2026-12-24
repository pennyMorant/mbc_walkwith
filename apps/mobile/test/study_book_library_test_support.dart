import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository_providers.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/presentation/bible_book_display.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_book_cell.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/study/presentation/study_tab.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'widget_test_fakes_study.dart';

/// The Study tab in a shell with a navigation bar, as the App shows it, on
/// a phone [width] wide with a home indicator [bottomInset] high. The member reads Romans 8. A reader route shows
/// `reader <bookId> <chapter>`.
Future<void> pumpStudyTab(
  WidgetTester tester, {
  required Locale locale,
  double width = 411,
  double textScale = 1,
  double bottomInset = 0,
}) async {
  tester.view.physicalSize = Size(width, 892);
  tester.view.devicePixelRatio = 1;
  tester.view.padding = FakeViewPadding(bottom: bottomInset);
  tester.view.viewPadding = FakeViewPadding(bottom: bottomInset);
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.view.resetPadding);
  addTearDown(tester.view.resetViewPadding);
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final router = GoRouter(
    initialLocation: '/study',
    routes: [
      ShellRoute(
        builder: (context, state, child) => Scaffold(
          body: child,
          bottomNavigationBar: NavigationBar(
            destinations: const [
              NavigationDestination(icon: Icon(Icons.book), label: 'Bible'),
              NavigationDestination(icon: Icon(Icons.person), label: 'Mine'),
            ],
          ),
        ),
        routes: [
          GoRoute(
            path: '/study',
            builder: (context, state) => const StudyTab(),
          ),
        ],
      ),
      GoRoute(
        name: AppRouteNames.studyReader,
        path: AppRoutePaths.studyReader,
        builder: (context, state) => Text(
          'reader ${state.pathParameters['bookId']} '
          '${state.pathParameters['chapter']}',
        ),
      ),
    ],
  );
  addTearDown(router.dispose);

  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(null),
        studyRepositoryProvider.overrideWithValue(_LocalizedStudyRepository()),
        readingPlanRepositoryProvider.overrideWithValue(
          MockReadingPlanRepository(),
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

/// Switches the Study tab to the testament labelled [label].
Future<void> selectTestament(WidgetTester tester, String label) async {
  await tester.tap(find.text(label).hitTestable().first);
  await tester.pumpAndSettle();
}

/// Every book cell of the shown testament, scrolling through the library:
/// each cell's book name and its rectangle. On the way it checks that every
/// name and count is whole inside its cell, with no Latin word split across
/// lines, and that nothing overflows.
Future<List<({String name, Rect rect})>> collectBookCells(
  WidgetTester tester,
) async {
  final cells = <String, ({String name, Rect rect})>{};
  final position = tester
      .state<ScrollableState>(find.byType(Scrollable).first)
      .position;
  position.jumpTo(0);
  await tester.pump();
  while (true) {
    for (final element in find.byType(BibleBookCell).evaluate()) {
      final cell = element.widget as BibleBookCell;
      final rect = _globalRect(element.renderObject! as RenderBox);
      cells[cell.book.id] = (
        name: bibleBookDisplayName(
          cell.book,
          useEnglishNames: cell.useEnglishNames,
        ),
        rect: rect,
      );
      _expectWholeText(element, rect);
    }
    expect(tester.takeException(), isNull);
    if (position.pixels >= position.maxScrollExtent) {
      break;
    }
    position.jumpTo((position.pixels + 300).clamp(0, position.maxScrollExtent));
    await tester.pump();
  }
  return cells.values.toList();
}

/// The number of distinct cell widths, the most cells in one row, and
/// whether the cells of every row share one height.
({int widths, int columns, bool rowsAligned}) gridShape(
  List<({String name, Rect rect})> cells,
) {
  String fixed(double value) => value.toStringAsFixed(1);
  final rowHeights = <String, Set<String>>{};
  for (final cell in cells) {
    rowHeights
        .putIfAbsent(fixed(cell.rect.top), () => {})
        .add(fixed(cell.rect.height));
  }
  return (
    widths: {for (final cell in cells) fixed(cell.rect.width)}.length,
    columns: {for (final cell in cells) fixed(cell.rect.left)}.length,
    rowsAligned: rowHeights.values.every((heights) => heights.length == 1),
  );
}

final _cjk = RegExp(r'[\u3000-\u9fff]');

void _expectWholeText(Element cell, Rect cellRect) {
  final paragraphs = find
      .descendant(
        of: find.byElementPredicate((e) => e == cell),
        matching: find.byType(RichText),
      )
      .evaluate()
      .map((element) => element.renderObject! as RenderParagraph);
  for (final paragraph in paragraphs) {
    final text = paragraph.text.toPlainText();
    expect(paragraph.didExceedMaxLines, isFalse, reason: text);
    final rect = _globalRect(paragraph);
    expect(
      cellRect.inflate(0.5).contains(rect.topLeft) &&
          cellRect.inflate(0.5).contains(rect.bottomRight),
      isTrue,
      reason: '"$text" $rect outside its cell $cellRect',
    );
    var start = 0;
    for (final word in text.split(' ')) {
      final end = start + word.length;
      if (!_cjk.hasMatch(word)) {
        final lines = paragraph
            .getBoxesForSelection(
              TextSelection(baseOffset: start, extentOffset: end),
            )
            .map((box) => box.top.round())
            .toSet();
        expect(
          lines.length,
          lessThanOrEqualTo(1),
          reason: '"$word" of "$text"',
        );
      }
      start = end + 1;
    }
  }
}

Rect _globalRect(RenderBox box) => box.localToGlobal(Offset.zero) & box.size;

/// Loads Roboto, the Android system font, as the App theme's `System`
/// family, so Latin names measure as on a phone. Call from `setUpAll`.
/// Chinese names need no font: the test font's square glyphs are as wide
/// as a Chinese font's.
Future<void> loadSystemFont() async {
  final root = Platform.environment['FLUTTER_ROOT'];
  final directory = Directory('$root/bin/cache/artifacts/material_fonts');
  final loader = FontLoader('System');
  for (final file in const [
    'Roboto-Regular.ttf',
    'Roboto-Medium.ttf',
    'Roboto-Bold.ttf',
    'Roboto-Black.ttf',
  ]) {
    final bytes = File('${directory.path}/$file').readAsBytesSync();
    loader.addFont(Future.value(ByteData.sublistView(bytes)));
  }
  await loader.load();
}

/// The fake Study repository, with the Spanish book names of the
/// Reina-Valera 1909 pack for that translation.
class _LocalizedStudyRepository extends WidgetTestFakeStudyRepository {
  static final Map<String, String> _spanishNames = () {
    final source = File(
      '../../packages/bible_content/sources/rvr1909/book_names.json',
    ).readAsStringSync();
    final books =
        (jsonDecode(source) as Map<String, Object?>)['books']! as List;
    return {
      for (final book in books.cast<Map<String, Object?>>())
        book['id']! as String: book['name']! as String,
    };
  }();

  @override
  Future<List<BibleBook>> getBibleBooks(String translationId) async {
    final books = await super.getBibleBooks(translationId);
    if (translationId != 'rvr1909') {
      return books;
    }
    return [
      for (final book in books)
        BibleBook(
          id: book.id,
          testament: book.testament,
          category: book.category,
          nameZh: _spanishNames[book.id]!,
          nameEn: book.nameEn,
          abbreviationZh: book.abbreviationZh,
          abbreviationEn: book.abbreviationEn,
          chapterCount: book.chapterCount,
          sortOrder: book.sortOrder,
        ),
    ];
  }
}
