import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/shared/widgets/app_bottom_sheet_scaffold.dart';

void main() {
  testWidgets(
    'opens the canonical scroll-controlled sheet with a drag handle',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () => showAppBottomSheet<void>(
                context: context,
                builder: (context) => const Text('Sheet content'),
              ),
              child: const Text('Open'),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open'));
      await tester.pumpAndSettle();

      final bottomSheet = tester.widget<BottomSheet>(find.byType(BottomSheet));
      expect(bottomSheet.showDragHandle, isTrue);
      expect(find.text('Sheet content'), findsOneWidget);
    },
  );

  testWidgets('opens on the root navigator, over a tab\'s navigation bar', (
    tester,
  ) async {
    final tabNavigator = GlobalKey<NavigatorState>();
    var barTaps = 0;
    // A tab as the App's shell holds it: its own navigator in the body of a
    // Scaffold whose navigation bar sits below.
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Navigator(
            key: tabNavigator,
            onGenerateRoute: (settings) => MaterialPageRoute<void>(
              builder: (context) => TextButton(
                onPressed: () => showAppBottomSheet<void>(
                  context: context,
                  builder: (context) => const Text('Sheet content'),
                ),
                child: const Text('Open'),
              ),
            ),
          ),
          bottomNavigationBar: NavigationBar(
            onDestinationSelected: (_) => barTaps += 1,
            destinations: const [
              NavigationDestination(icon: Icon(Icons.book), label: 'Bible'),
              NavigationDestination(icon: Icon(Icons.person), label: 'Mine'),
            ],
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();

    final sheetNavigator = Navigator.of(
      tester.element(find.text('Sheet content')),
    );
    expect(sheetNavigator, isNot(tabNavigator.currentState));
    expect(tabNavigator.currentState!.canPop(), isFalse);
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);

    // A tap on the bar reaches the sheet's barrier, not the bar.
    await tester.tap(find.text('Mine'), warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(barTaps, 0);
    expect(find.text('Sheet content'), findsNothing);
  });

  testWidgets('lets a sheet grow past the default height to its content', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(400, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => showAppBottomSheet<void>(
              context: context,
              showDragHandle: false,
              builder: (context) => const SizedBox(height: 600),
            ),
            child: const Text('Open'),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();

    final bottomSheet = tester.widget<BottomSheet>(find.byType(BottomSheet));
    expect(bottomSheet.showDragHandle, isFalse);
    // Taller than the 9/16 of the screen a sheet that is not scroll
    // controlled stops at.
    expect(tester.getSize(find.byType(BottomSheet)).height, 600);
  });

  testWidgets('adds keyboard inset to the canonical sheet padding', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(viewInsets: const EdgeInsets.only(bottom: 280)),
          child: child!,
        ),
        home: const Scaffold(
          resizeToAvoidBottomInset: false,
          body: AppBottomSheetScaffold(
            child: SizedBox(height: 600, child: Text('Form content')),
          ),
        ),
      ),
    );

    final scrollView = tester.widget<SingleChildScrollView>(
      find.byType(SingleChildScrollView),
    );
    final padding = scrollView.padding!.resolve(TextDirection.ltr);

    expect(padding, const EdgeInsets.fromLTRB(20, 0, 20, 300));
    expect(find.text('Form content'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
