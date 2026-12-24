import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';
import 'package:mbc_walkwith/shared/utils/date_period.dart';

import 'sermons_tab_test_support.dart';

/// The sermons tab opens on the newest sermons; a month is one step away and
/// so is the way back.
void main() {
  final january = DatePeriod.fromDate(
    mode: DatePeriodMode.month,
    date: DateTime(DateTime.now().year, 1),
  );
  const januaryLabel = 'Jan';

  Future<void> chooseJanuary(WidgetTester tester) async {
    await tester.tap(find.byTooltip('Choose date range'));
    await tester.pumpAndSettle();
    await tester.tap(find.text(januaryLabel));
    await settleTab(tester);
  }

  void expectRecentRequest(SermonListRequest request) {
    expect(request.from, isNull);
    expect(request.to, isNull);
    expect(request.limit, SermonListRequest.recentLimit);
    expect(request.isRecent, isTrue);
  }

  testWidgets('the tab first lists the four newest sermons, with no dates', (
    tester,
  ) async {
    final repository = RecordingSermonsRepository();
    await pumpSermonsTab(tester, repository: repository);

    expect(SermonListRequest.recentLimit, 4);
    expectRecentRequest(repository.requests.first);
    expect(find.text('Recent'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Tab sermon 3'), 200);
    expect(find.text('Tab sermon 4'), findsNothing);
  });

  testWidgets('choosing a month lists that month', (tester) async {
    final repository = RecordingSermonsRepository();
    await pumpSermonsTab(tester, repository: repository);

    await chooseJanuary(tester);

    expect(repository.lastRequest.from, january.queryFrom);
    expect(repository.lastRequest.to, january.queryTo);
    expect(repository.lastRequest.limit, 50);
    expect(repository.lastRequest.isRecent, isFalse);
    expect(find.text(januaryLabel), findsOneWidget);
    expect(find.text('Recent'), findsNothing);
  });

  testWidgets('"Recent sermons" in the month sheet goes back to the newest', (
    tester,
  ) async {
    final repository = RecordingSermonsRepository();
    await pumpSermonsTab(tester, repository: repository);
    await chooseJanuary(tester);

    await tester.tap(find.byTooltip('Choose date range'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Recent sermons'));
    await settleTab(tester);

    expectRecentRequest(repository.lastRequest);
    expect(find.text('Recent'), findsOneWidget);
  });

  testWidgets('the clear action next to a month goes back to the newest', (
    tester,
  ) async {
    final repository = RecordingSermonsRepository();
    await pumpSermonsTab(tester, repository: repository);
    expect(find.byTooltip('Back to recent sermons'), findsNothing);
    await chooseJanuary(tester);

    await tester.tap(find.byTooltip('Back to recent sermons'));
    await settleTab(tester);

    expectRecentRequest(repository.lastRequest);
    expect(find.byTooltip('Back to recent sermons'), findsNothing);
  });

  testWidgets('"See earlier sermons" under the list opens the month sheet', (
    tester,
  ) async {
    final repository = RecordingSermonsRepository();
    await pumpSermonsTab(tester, repository: repository);

    final seeEarlier = find.text('See earlier sermons');
    await tester.scrollUntilVisible(seeEarlier, 200);
    await tester.tap(seeEarlier);
    await tester.pumpAndSettle();

    expect(find.text('Recent sermons'), findsOneWidget);
    await tester.tap(find.text(januaryLabel));
    await settleTab(tester);
    expect(repository.lastRequest.from, january.queryFrom);
    // A month's list has no entry for earlier sermons.
    expect(find.text('See earlier sermons'), findsNothing);
  });

  testWidgets('an empty month offers the way back to the recent sermons', (
    tester,
  ) async {
    final repository = RecordingSermonsRepository();
    await pumpSermonsTab(tester, repository: repository);
    await chooseJanuary(tester);

    expect(find.text('No sermons this month'), findsOneWidget);
    expect(
      find.text('Choose another month above, or pull down to refresh.'),
      findsOneWidget,
    );
    await tester.tap(
      find.widgetWithText(FilledButton, 'Back to recent sermons'),
    );
    await settleTab(tester);

    expectRecentRequest(repository.lastRequest);
    expect(find.text('Tab sermon 0'), findsWidgets);
  });

  testWidgets('no sermons at all names no month and stays refreshable', (
    tester,
  ) async {
    await pumpSermonsTab(tester, repository: RecordingSermonsRepository([]));

    expect(find.text('No sermons yet'), findsOneWidget);
    expect(
      find.text(
        'New sermons appear here once the church publishes them. '
        'Pull down to refresh.',
      ),
      findsOneWidget,
    );
    expect(find.text('Back to recent sermons'), findsNothing);
    expect(find.text('See earlier sermons'), findsNothing);
    expect(find.byType(RefreshIndicator), findsOneWidget);
  });
}
