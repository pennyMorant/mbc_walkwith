import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../domain/reading_plan_session.dart';

/// A Bible reader route opened for a reading plan day instead of the
/// member's own reading.
///
/// The route says so in its location (`source=plan` and the plan's title)
/// and passes the day as its `extra`. [queryParameters] and [extra] write
/// that, and [fromRoute] reads it back for `app_router`; no other code
/// spells them. It lives with the plans rather than the reader because
/// the plan screens open a day and only `bible/` may import
/// `reading_plans/`; the reader's own links and page use it from there.
class ReadingPlanReaderRoute {
  const ReadingPlanReaderRoute({required this.title, this.session});

  /// The route of [session]'s day.
  ReadingPlanReaderRoute.forSession(ReadingPlanSessionContext session)
    : this(title: session.planTitle, session: session);

  /// The plan's title; empty when it is not known.
  final String title;

  /// The plan day: its passages and the assignment it is checked in for.
  /// Null when the route lost it (`extra` is not part of the location); the
  /// reader still reads the chapter for the plan.
  final ReadingPlanSessionContext? session;

  static const _sourceKey = 'source';
  static const _planSource = 'plan';
  static const _titleKey = 'planTitle';

  Map<String, String> get queryParameters => {
    _sourceKey: _planSource,
    if (title.isNotEmpty) _titleKey: title,
  };

  Object? get extra => session;

  /// The plan day a reader route with [queryParameters] and [extra] was
  /// opened for; null when it was opened for the member's own reading.
  static ReadingPlanReaderRoute? fromRoute(
    Map<String, String> queryParameters,
    Object? extra,
  ) {
    final session = extra is ReadingPlanSessionContext ? extra : null;
    if (session == null && queryParameters[_sourceKey] != _planSource) {
      return null;
    }
    return ReadingPlanReaderRoute(
      title: session?.planTitle ?? queryParameters[_titleKey] ?? '',
      session: session,
    );
  }
}

/// Opens the Bible reader at [session]'s current passage for its plan day;
/// with [replace], in place of the reader on top (the day's next passage).
void openReadingPlanDayInReader(
  BuildContext context,
  ReadingPlanSessionContext session, {
  bool replace = false,
}) {
  final reference = session.currentReference;
  if (reference == null) {
    return;
  }
  final plan = ReadingPlanReaderRoute.forSession(session);
  final pathParameters = {
    'bookId': reference.bookId,
    'chapter': '${reference.chapter}',
  };
  final queryParameters = {
    'verse': '${reference.startVerse}',
    ...plan.queryParameters,
  };
  if (replace) {
    context.pushReplacementNamed(
      AppRouteNames.studyReader,
      pathParameters: pathParameters,
      queryParameters: queryParameters,
      extra: plan.extra,
    );
  } else {
    context.pushNamed(
      AppRouteNames.studyReader,
      pathParameters: pathParameters,
      queryParameters: queryParameters,
      extra: plan.extra,
    );
  }
}
