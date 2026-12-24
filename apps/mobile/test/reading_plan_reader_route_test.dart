import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan_session.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/reading_plan_reader_route.dart';

/// What opening the reader for a plan day writes into the route, read back
/// as `app_router` reads it.
void main() {
  test('a plan day reads back as the same day and title', () {
    final written = ReadingPlanReaderRoute.forSession(_session);

    final read = ReadingPlanReaderRoute.fromRoute(
      written.queryParameters,
      written.extra,
    );

    expect(read, isNotNull);
    expect(read!.session, same(_session));
    expect(read.title, _session.planTitle);
  });

  test('a plan day whose route lost the day stays a plan day with its '
      'title', () {
    final written = ReadingPlanReaderRoute.forSession(_session);

    final read = ReadingPlanReaderRoute.fromRoute(
      written.queryParameters,
      null,
    );

    expect(read, isNotNull);
    expect(read!.session, isNull);
    expect(read.title, _session.planTitle);
  });

  test('a route without a plan day is the member\'s own reading', () {
    expect(ReadingPlanReaderRoute.fromRoute(const {}, null), isNull);
    expect(
      ReadingPlanReaderRoute.fromRoute(const {'verse': '3'}, 'not a plan day'),
      isNull,
    );
  });

  testWidgets('opening a plan day in the reader goes through the router and '
      'reads back the same', (tester) async {
    final opened = <GoRouterState>[];
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (context, state) => const Scaffold(body: Text('Home')),
        ),
        GoRoute(
          path: AppRoutePaths.studyReader,
          name: AppRouteNames.studyReader,
          builder: (context, state) {
            opened.add(state);
            return const Scaffold(body: Text('Reader'));
          },
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));

    openReadingPlanDayInReader(tester.element(find.text('Home')), _session);
    await tester.pumpAndSettle();

    final first = opened.last;
    expect(first.pathParameters, {'bookId': 'jhn', 'chapter': '3'});
    expect(first.uri.queryParameters['verse'], '16');
    final read = ReadingPlanReaderRoute.fromRoute(
      first.uri.queryParameters,
      first.extra,
    );
    expect(read!.session, same(_session));
    expect(read.title, _session.planTitle);

    // The day's next passage replaces the reader on top.
    final next = _session.copyWith(currentIndex: 1);
    openReadingPlanDayInReader(
      tester.element(find.text('Reader')),
      next,
      replace: true,
    );
    await tester.pumpAndSettle();

    final second = opened.last;
    expect(second.pathParameters, {'bookId': 'jhn', 'chapter': '4'});
    expect(second.uri.queryParameters['verse'], '1');
    expect(
      ReadingPlanReaderRoute.fromRoute(
        second.uri.queryParameters,
        second.extra,
      )!.session,
      same(next),
    );
    expect(router.canPop(), isTrue);
    router.pop();
    await tester.pumpAndSettle();
    expect(find.text('Home'), findsOneWidget);

    // The location alone, without the day, still opens it for the plan.
    router.go(second.uri.toString());
    await tester.pumpAndSettle();
    final fromLocation = ReadingPlanReaderRoute.fromRoute(
      opened.last.uri.queryParameters,
      opened.last.extra,
    );
    expect(fromLocation!.session, isNull);
    expect(fromLocation.title, _session.planTitle);
  });
}

final _session = ReadingPlanSessionContext(
  planId: 'synthetic-plan',
  planTitle: 'Synthetic plan: love & light 爱与光',
  assignmentId: 'synthetic-assignment',
  dayId: 'synthetic-day-1',
  dayNumber: 1,
  references: const [
    ScriptureReference(
      bookId: 'jhn',
      chapter: 3,
      startVerse: 16,
      endVerse: 21,
      referenceLabel: 'John 3:16-21',
    ),
    ScriptureReference(
      bookId: 'jhn',
      chapter: 4,
      startVerse: 1,
      endVerse: 10,
      referenceLabel: 'John 4:1-10',
    ),
  ],
);
