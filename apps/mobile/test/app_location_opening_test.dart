import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/app/app_location_opening.dart';

/// A notification that names a tab shows the tab itself: nothing opened
/// before stays over it.
void main() {
  for (final tab in ['a', 'b']) {
    for (final (stack, pages) in [
      ('a sheet', <String>[]),
      ('a page over a sheet', ['/p']),
      ('two pages over a sheet', ['/p', '/q']),
    ]) {
      testWidgets('opening tab $tab closes $stack', (tester) async {
        final router = await _openSheetOnTabA(tester);
        for (final page in pages) {
          openAppLocation(router, page);
          await tester.pumpAndSettle();
        }

        openAppLocation(router, '/$tab');
        await tester.pumpAndSettle();

        expect(find.text('tab $tab').hitTestable(), findsOneWidget);
        expect(find.text('sheet', skipOffstage: false), findsNothing);
        expect(router.state.uri.toString(), '/$tab');
        expect(router.canPop(), isFalse);

        // The router still works: a page opens over the tab and goes back.
        openAppLocation(router, '/p');
        await tester.pumpAndSettle();
        expect(find.text('page p'), findsOneWidget);
        router.pop();
        await tester.pumpAndSettle();
        expect(find.text('tab $tab').hitTestable(), findsOneWidget);
      });
    }
  }

  testWidgets('a page opens over a sheet, once, and back returns to it', (
    tester,
  ) async {
    final router = await _openSheetOnTabA(tester);

    openAppLocation(router, '/p');
    await tester.pumpAndSettle();
    openAppLocation(router, '/p');
    await tester.pumpAndSettle();
    expect(find.text('page p'), findsOneWidget);

    router.pop();
    await tester.pumpAndSettle();
    expect(find.text('page p'), findsNothing);
    expect(find.text('sheet').hitTestable(), findsOneWidget);
  });
}

Future<GoRouter> _openSheetOnTabA(WidgetTester tester) async {
  final router = GoRouter(
    initialLocation: '/a',
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => Scaffold(body: shell),
        branches: [
          for (final tab in ['a', 'b'])
            StatefulShellBranch(
              routes: [
                GoRoute(path: '/$tab', builder: (_, _) => Text('tab $tab')),
              ],
            ),
        ],
      ),
      for (final page in ['p', 'q'])
        GoRoute(
          path: '/$page',
          builder: (_, _) => Scaffold(body: Text('page $page')),
        ),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(MaterialApp.router(routerConfig: router));
  await tester.pumpAndSettle();
  showModalBottomSheet<void>(
    context: tester.element(find.text('tab a')),
    useRootNavigator: true,
    builder: (_) => const Text('sheet'),
  ).ignore();
  await tester.pumpAndSettle();
  return router;
}
