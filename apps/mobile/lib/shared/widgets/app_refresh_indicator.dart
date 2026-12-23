import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/diagnostics/app_error_reporter.dart';
import '../../core/diagnostics/unexpected_error_reporting.dart';

/// Pull to refresh for every App screen.
///
/// [RefreshIndicator] drops the future [onRefresh] returns once it completes,
/// so a refresh that fails (offline, for example) would surface as an
/// uncaught error. The refreshed providers already hold that failure and the
/// screen shows it; the indicator only has to stop. A failure is still
/// reported with `reportUnlessExpected`: backend answers and network failures
/// are expected, and a provider failure `ProviderFailureReporter` already
/// reported is the same error object, so only a failure nothing else
/// reported, such as a broken refresh action, adds a report. Screens use this
/// widget instead of [RefreshIndicator] (`check:sdk-boundaries`).
class AppRefreshIndicator extends ConsumerWidget {
  const AppRefreshIndicator({
    super.key,
    required this.onRefresh,
    required this.child,
    this.triggerMode = RefreshIndicatorTriggerMode.onEdge,
    this.notificationPredicate = defaultScrollNotificationPredicate,
    this.adaptive = false,
  });

  final Future<void> Function() onRefresh;
  final Widget child;
  final RefreshIndicatorTriggerMode triggerMode;
  final ScrollNotificationPredicate notificationPredicate;

  /// Uses the platform's indicator, as [RefreshIndicator.adaptive] does.
  final bool adaptive;

  Future<void> _settledRefresh(AppErrorReporter errorReporter) {
    return Future<void>.sync(onRefresh).then<void>(
      (_) {},
      onError: (Object error, StackTrace stack) {
        errorReporter.reportUnlessExpected(
          error,
          stack,
          context: 'refreshing a screen',
        );
      },
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Future<void> refresh() =>
        _settledRefresh(ref.read(appErrorReporterProvider));
    if (adaptive) {
      return RefreshIndicator.adaptive(
        onRefresh: refresh,
        triggerMode: triggerMode,
        notificationPredicate: notificationPredicate,
        child: child,
      );
    }
    return RefreshIndicator(
      onRefresh: refresh,
      triggerMode: triggerMode,
      notificationPredicate: notificationPredicate,
      child: child,
    );
  }
}
