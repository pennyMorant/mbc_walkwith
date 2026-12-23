import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../features/sermons/domain/sermon.dart';
import '../domain/bible_reading_source.dart';
import '../domain/reading_plan_session.dart';

/// Route changes made from the Bible reader: another chapter, a sermon
/// reference, the next reading-plan passage, and leaving the reader.
class BibleReaderNavigation {
  const BibleReaderNavigation({
    required this.context,
    required this.bookId,
    required this.readingSource,
    required this.readingPlanTitle,
    required this.readingPlanSession,
  });

  final BuildContext context;
  final String bookId;
  final BibleReadingSource readingSource;

  bool get _isPlan => readingSource == BibleReadingSource.readingPlan;
  final String? readingPlanTitle;
  final ReadingPlanSessionContext? readingPlanSession;

  void openChapter(int chapter) {
    context.pushReplacementNamed(
      AppRouteNames.studyReader,
      pathParameters: {'bookId': bookId, 'chapter': '$chapter'},
      queryParameters: {
        if (_isPlan) 'source': 'plan',
        if (_isPlan && readingPlanTitle != null && readingPlanTitle!.isNotEmpty)
          'planTitle': readingPlanTitle!,
      },
      extra: readingPlanSession,
    );
  }

  void openSermonReference(SermonReference reference) {
    context.pushNamed(
      AppRouteNames.studyReader,
      pathParameters: {
        'bookId': reference.bookId,
        'chapter': '${reference.chapter}',
      },
      queryParameters: {'verseId': reference.verseId},
    );
  }

  void openNextPlanReference({required bool completedPlanDayLocally}) {
    final session = readingPlanSession;
    final nextRef = session?.nextReference;
    if (session == null || nextRef == null) {
      return;
    }
    final nextSession = session.copyWith(
      currentIndex: session.safeIndex + 1,
      isDayCompleted: completedPlanDayLocally || session.isDayCompleted,
    );
    context.pushReplacementNamed(
      AppRouteNames.studyReader,
      pathParameters: {
        'bookId': nextRef.bookId,
        'chapter': '${nextRef.chapter}',
      },
      queryParameters: {
        'verse': '${nextRef.startVerse}',
        'source': 'plan',
        if (nextSession.planTitle.isNotEmpty)
          'planTitle': nextSession.planTitle,
      },
      extra: nextSession,
    );
  }

  void leaveReader() {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.study);
  }
}
