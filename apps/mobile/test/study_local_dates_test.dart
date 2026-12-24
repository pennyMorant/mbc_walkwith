import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_note.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_assignment_card.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_history_sheet.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/verse_shared_note_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'reading_plan_test_support.dart';

/// Plan and note times arrive as UTC instants. They show on the member's own
/// calendar day: a plan ended at 23:30 UTC ended "tomorrow" east of UTC and
/// at 00:30 UTC ended "yesterday" west of it.
void main() {
  final instant = _instantAcrossMidnight();

  /// Checked once the App's localizations, and with them the date formats,
  /// have loaded.
  void expectLocalDay(String Function(String day) label) {
    final localDay = DateFormat.yMMMd('en').format(instant.toLocal());
    final utcDay = DateFormat.yMMMd('en').format(instant);
    expect(find.text(label(localDay)), findsOneWidget);
    if (utcDay != localDay) {
      expect(find.text(label(utcDay)), findsNothing);
    }
  }

  testWidgets('a plan in progress shows the day it started here', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        ReadingPlanAssignmentCard(
          assignment: _assignment(startedAt: instant),
          onTap: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();

    expectLocalDay((day) => 'Started $day');
  });

  testWidgets('a plan in history shows the day it ended here', (tester) async {
    final ended = _assignment(
      startedAt: DateTime.utc(2026, 9, 1),
      endedAt: instant,
    );
    final detail = readingPlanAssignmentDetailProvider.overrideWith(
      (ref, id) async => ReadingPlanAssignmentDetail(
        assignment: ended,
        days: const [],
        canRestart: false,
      ),
    );
    await tester.pumpWidget(
      _app(
        ReadingPlanAssignmentCard(assignment: ended, onTap: () {}),
        overrides: [detail],
      ),
    );
    await tester.pumpAndSettle();
    expectLocalDay((day) => 'Ended $day');

    await tester.pumpWidget(
      _app(
        ReadingPlanHistorySheet(assignmentId: ended.id, onRestart: (_) {}),
        overrides: [detail],
      ),
    );
    await tester.pumpAndSettle();
    expectLocalDay((day) => 'Ended $day');
  });

  testWidgets('a shared verse note shows the day it was written here', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        SharedVerseNoteCard(
          note: BibleVerseNote(
            id: 'note-1',
            verseId: 'jhn.3.16',
            bookId: 'jhn',
            chapter: 3,
            verse: 16,
            content: 'For God so loved the world.',
            authorType: BibleVerseNoteAuthorType.member,
            authorDisplayName: 'Member',
            isMine: false,
            createdAt: instant,
            updatedAt: instant,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expectLocalDay((day) => day);
  });
}

/// An instant whose calendar day on this device differs from its UTC day,
/// wherever the device is off UTC: late in the UTC day east of it, early in
/// it west of it.
DateTime _instantAcrossMidnight() {
  final offset = DateTime.utc(2026, 9, 15, 12).toLocal().timeZoneOffset;
  return offset.isNegative
      ? DateTime.utc(2026, 9, 15, 0, 30)
      : DateTime.utc(2026, 9, 15, 23, 30);
}

Widget _app(Widget child, {List<Override> overrides = const []}) {
  return ProviderScope(
    overrides: [noQueuedReadingPlanDays, ...overrides],
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: Scaffold(body: child),
    ),
  );
}

ReadingPlanAssignment _assignment({
  required DateTime startedAt,
  DateTime? endedAt,
}) {
  final ended = endedAt != null;
  return ReadingPlanAssignment(
    id: 'assignment-1',
    planId: 'plan-1',
    planTitle: 'Synthetic gospel week',
    planDurationDays: 7,
    attemptNumber: 1,
    userType: ReadingPlanUserType.external,
    userId: 'ext-test',
    sourceType: ReadingPlanAssignmentSourceType.self,
    sourceId: null,
    status: ended
        ? ReadingPlanAssignmentStatus.abandoned
        : ReadingPlanAssignmentStatus.active,
    startedAt: startedAt,
    completedAt: null,
    endedAt: endedAt,
    progress: const [],
    createdAt: startedAt,
    updatedAt: endedAt ?? startedAt,
  );
}
