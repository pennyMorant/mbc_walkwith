import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/providers/provider_cache_window.dart';

const _window = Duration(minutes: 5);
const _second = Duration(seconds: 1);

final _cached = Provider.autoDispose<int>((ref) {
  ref.keepAliveFor(_window);
  return 1;
});

void main() {
  testWidgets('a listener that resumes after a long pause still leaves a '
      'window when it goes', (tester) async {
    final container = _container();
    final listener = container.listen(_cached, (_, _) {});

    // A consumer under another route or in an inactive tab is paused.
    listener.pause();
    await tester.pump(_window * 2);
    expect(container.exists(_cached), isTrue);

    listener.resume();
    await tester.pump();
    listener.close();
    await tester.pump(_window - _second);
    expect(container.exists(_cached), isTrue);
    await tester.pump(_second);
    expect(container.exists(_cached), isFalse);
  });

  testWidgets('a listener that goes while paused still leaves a window', (
    tester,
  ) async {
    final container = _container();
    final listener = container.listen(_cached, (_, _) {});

    listener.pause();
    await tester.pump(_window * 2);
    listener.close();
    await tester.pump(_window - _second);
    expect(container.exists(_cached), isTrue);
    await tester.pump(_second);
    expect(container.exists(_cached), isFalse);
  });

  testWidgets('a page covered by another route keeps its window', (
    tester,
  ) async {
    final container = _container();
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          navigatorKey: navigator,
          home: Consumer(
            builder: (context, ref, _) => Text('${ref.watch(_cached)}'),
          ),
        ),
      ),
    );

    // The covered page's subscription pauses while the other route is on
    // top, for longer than the window.
    navigator.currentState!.push(
      MaterialPageRoute<void>(builder: (_) => const Text('other')),
    );
    await tester.pumpAndSettle();
    await tester.pump(_window * 2);
    navigator.currentState!.pop();
    await tester.pumpAndSettle();
    expect(container.exists(_cached), isTrue);

    // Leaving the page now keeps the provider for the full window.
    navigator.currentState!.pushReplacement(
      MaterialPageRoute<void>(builder: (_) => const Text('elsewhere')),
    );
    await tester.pumpAndSettle();
    await tester.pump(_window - _second);
    expect(container.exists(_cached), isTrue);
    await tester.pump(_second);
    await tester.pump();
    expect(container.exists(_cached), isFalse);
  });
}

ProviderContainer _container() {
  final container = ProviderContainer();
  addTearDown(container.dispose);
  return container;
}
