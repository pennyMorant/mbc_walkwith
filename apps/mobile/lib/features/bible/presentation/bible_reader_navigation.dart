import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../features/sermons/domain/sermon.dart';
import '../../reading_plans/presentation/reading_plan_reader_route.dart';

/// Route changes made from the Bible reader: another chapter, a sermon
/// reference, the next reading-plan passage, and leaving the reader.
class BibleReaderNavigation {
  const BibleReaderNavigation({
    required this.context,
    required this.bookId,
    required this.plan,
  });

  final BuildContext context;
  final String bookId;

  /// The reading plan day the reader shows; null for personal reading.
  final ReadingPlanReaderRoute? plan;

  /// Opens [chapter] in place of this reader, read for the same reason.
  void openChapter(int chapter) {
    context.pushReplacementNamed(
      AppRouteNames.studyReader,
      pathParameters: {'bookId': bookId, 'chapter': '$chapter'},
      queryParameters: plan?.queryParameters ?? const {},
      extra: plan?.extra,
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

  void openNextPlanReference() {
    final session = plan?.session;
    if (session == null || !session.hasNextReference) {
      return;
    }
    openReadingPlanDayInReader(
      context,
      session.copyWith(currentIndex: session.safeIndex + 1),
      replace: true,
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
