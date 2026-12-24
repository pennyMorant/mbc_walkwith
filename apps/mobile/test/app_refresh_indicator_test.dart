import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/diagnostics/provider_failure_reporting.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
import 'package:mbc_walkwith/core/providers/shown_content.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_refresh_indicator.dart';

final _brokenProvider = FutureProvider<int>((ref) async {
  throw FormatException('Expected "status" to be a known value');
});

final _hint = lookupAppLocalizations(const Locale('en'))
    .refreshFailedShowingEarlierContent;

void main() {
  late LocalAppErrorReporter reporter;

  setUp(() {
    reporter = LocalAppErrorReporter(logToConsole: false);
  });

  Future<void> showScreen(
    WidgetTester tester,
    Widget screen, {
    List<Override> overrides = const [],
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        observers: [ProviderFailureReporter(reporter)],
        overrides: [
          appErrorReporterProvider.overrideWithValue(reporter),
          ...overrides,
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: screen),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  /// A pull, as the member's drag starts it.
  Future<void> pull(WidgetTester tester) async {
    // show() completes with the refresh, which needs frames.
    unawaited(
      tester.state<RefreshIndicatorState>(find.byType(RefreshIndicator)).show(),
    );
    await tester.pumpAndSettle();
  }

  Future<void> pullToRefresh(
    WidgetTester tester, {
    required Future<void> Function(WidgetRef ref) onRefresh,
    bool adaptive = false,
  }) async {
    await showScreen(
      tester,
      Consumer(
        builder: (context, ref, _) => AppRefreshIndicator(
          adaptive: adaptive,
          showsContent: false,
          onRefresh: () => onRefresh(ref),
          child: ListView(children: const [Text('content')]),
        ),
      ),
    );
    await pull(tester);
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

  group('the member learns that a failed pull kept the content', () {
    late _Content content;

    Future<void> showContent(WidgetTester tester, Widget screen) {
      return showScreen(
        tester,
        screen,
        overrides: [_contentSourceProvider.overrideWithValue(content)],
      );
    }

    setUp(() => content = _Content());

    testWidgets('a failed pull on content says it was loaded before, once', (
      tester,
    ) async {
      await showContent(tester, const _KeepingScreen());
      content.offline = true;

      await pull(tester);

      expect(content.loads, 2);
      expect(find.text('content 1'), findsOneWidget);
      expect(find.widgetWithText(SnackBar, _hint), findsOneWidget);
      expect(reporter.recentReports, isEmpty);

      // Pulling again while it shows adds none behind it.
      await pull(tester);
      expect(content.loads, 3);
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(find.byType(SnackBar), findsNothing);
    });

    testWidgets('a failed pull without content leaves it to the error view', (
      tester,
    ) async {
      content.offline = true;
      await showContent(tester, const _KeepingScreen());
      expect(find.text('error view'), findsOneWidget);

      await pull(tester);

      expect(content.loads, 2);
      expect(find.text('error view'), findsOneWidget);
      expect(find.byType(SnackBar), findsNothing);
    });

    testWidgets('a screen that shows its error view in place of the content '
        'it had gets no hint', (tester) async {
      await showContent(tester, const _DroppingScreen());
      content.offline = true;

      await pull(tester);

      expect(content.loads, 2);
      expect(find.text('error view'), findsOneWidget);
      expect(find.byType(SnackBar), findsNothing);
    });

    testWidgets('a pull that refreshes says nothing', (tester) async {
      await showContent(tester, const _KeepingScreen());

      await pull(tester);

      expect(find.text('content 2'), findsOneWidget);
      expect(find.byType(SnackBar), findsNothing);
    });

    testWidgets('content that cannot load in a new App language keeps '
        'quiet', (tester) async {
      await showContent(tester, const _KeepingScreen());
      content.offline = true;
      final container = ProviderScope.containerOf(
        tester.element(find.byType(_KeepingScreen)),
      );
      final next = container.read(appContentLocaleProvider) == 'es'
          ? 'en'
          : 'es';

      container.read(appContentLocaleProvider.notifier).followDeviceLocales([
        Locale(next),
      ]);
      await tester.pumpAndSettle();

      expect(content.loads, 2);
      expect(find.text('content 1'), findsOneWidget);
      expect(find.byType(SnackBar), findsNothing);
    });
  });
}

/// Content the backend localizes, numbered by load; [offline] fails each
/// load from then on.
class _Content {
  var loads = 0;
  var offline = false;

  Future<String> load() async {
    loads += 1;
    if (offline) {
      throw const ApiError(
        message: 'offline',
        code: ApiError.networkRequestFailedCode,
      );
    }
    return 'content $loads';
  }
}

final _contentSourceProvider = Provider<_Content>(
  (ref) => throw UnimplementedError('override in the test'),
);

final _contentProvider = FutureProvider<String>((ref) {
  ref.refreshOnContentLocaleChange();
  return ref.watch(_contentSourceProvider).load();
});

Future<void> _refreshContent(WidgetRef ref) =>
    ref.refresh(_contentProvider.future);

/// Keeps its content through a failed refresh (`shown`), the indicator
/// around its error view too.
class _KeepingScreen extends ConsumerWidget {
  const _KeepingScreen();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(_contentProvider).shown;
    return AppRefreshIndicator(
      onRefresh: () => _refreshContent(ref),
      showsContent: state.hasValue,
      child: ListView(
        children: [
          state.when(
            data: Text.new,
            error: (_, _) => const Text('error view'),
            loading: () => const Text('loading'),
          ),
        ],
      ),
    );
  }
}

/// Shows the error view in place of its content once a refresh fails, the
/// indicator only around the content.
class _DroppingScreen extends ConsumerWidget {
  const _DroppingScreen();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return ref
        .watch(_contentProvider)
        .when(
          data: (value) => AppRefreshIndicator(
            onRefresh: () => _refreshContent(ref),
            showsContent: true,
            child: ListView(children: [Text(value)]),
          ),
          error: (_, _) => const Text('error view'),
          loading: () => const Text('loading'),
        );
  }
}
