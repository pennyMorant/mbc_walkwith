import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/diagnostics/provider_failure_reporting.dart';
import 'package:mbc_walkwith/shared/widgets/app_refresh_indicator.dart';

final _brokenProvider = FutureProvider<int>((ref) async {
  throw FormatException('Expected "status" to be a known value');
});

void main() {
  late LocalAppErrorReporter reporter;

  setUp(() {
    reporter = LocalAppErrorReporter(logToConsole: false);
  });

  Future<void> pullToRefresh(
    WidgetTester tester, {
    required Future<void> Function(WidgetRef ref) onRefresh,
    bool adaptive = false,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        observers: [ProviderFailureReporter(reporter)],
        overrides: [appErrorReporterProvider.overrideWithValue(reporter)],
        child: MaterialApp(
          home: Consumer(
            builder: (context, ref, _) => AppRefreshIndicator(
              adaptive: adaptive,
              onRefresh: () => onRefresh(ref),
              child: ListView(children: const [Text('content')]),
            ),
          ),
        ),
      ),
    );

    // show() completes with the refresh, which needs frames.
    unawaited(
      tester.state<RefreshIndicatorState>(find.byType(RefreshIndicator)).show(),
    );
    await tester.pumpAndSettle();
  }

  for (final adaptive in [false, true]) {
    testWidgets(
      'a failed pull to refresh stops the indicator without an uncaught '
      'error (adaptive: $adaptive)',
      (tester) async {
        var refreshes = 0;
        await pullToRefresh(
          tester,
          adaptive: adaptive,
          onRefresh: (_) async {
            refreshes += 1;
            throw const ApiError(message: 'The backend is offline.');
          },
        );

        expect(refreshes, 1);
        expect(tester.takeException(), isNull);
        expect(find.byType(RefreshProgressIndicator), findsNothing);
        // The screen explains a backend or network failure.
        expect(reporter.recentReports, isEmpty);
      },
    );
  }

  testWidgets('a refresh that breaks for any other reason is reported', (
    tester,
  ) async {
    await pullToRefresh(
      tester,
      onRefresh: (_) => throw StateError('refresh action broke'),
    );

    expect(tester.takeException(), isNull);
    expect(
      [for (final report in reporter.recentReports) report.errorType],
      ['StateError'],
    );
    expect(reporter.recentReports.single.context, 'refreshing a screen');
  });

  testWidgets('a provider failure is reported once, by the provider '
      'observer', (tester) async {
    await pullToRefresh(
      tester,
      onRefresh: (ref) => ref.refresh(_brokenProvider.future),
    );

    expect(tester.takeException(), isNull);
    expect(
      [for (final report in reporter.recentReports) report.context],
      ['loading ${_brokenProvider.runtimeType}'],
    );
  });
}
