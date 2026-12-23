import 'package:flutter/material.dart';

/// Pull to refresh for every App screen.
///
/// [RefreshIndicator] drops the future [onRefresh] returns once it completes,
/// so a refresh that fails (offline, for example) would surface as an
/// uncaught error. The refreshed providers already hold that failure and the
/// screen shows it; the indicator only has to stop. Screens use this widget
/// instead of [RefreshIndicator] (`check:sdk-boundaries`).
class AppRefreshIndicator extends StatelessWidget {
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

  Future<void> _settledRefresh() {
    return onRefresh().then<void>((_) {}, onError: (Object _) {});
  }

  @override
  Widget build(BuildContext context) {
    if (adaptive) {
      return RefreshIndicator.adaptive(
        onRefresh: _settledRefresh,
        triggerMode: triggerMode,
        notificationPredicate: notificationPredicate,
        child: child,
      );
    }
    return RefreshIndicator(
      onRefresh: _settledRefresh,
      triggerMode: triggerMode,
      notificationPredicate: notificationPredicate,
      child: child,
    );
  }
}
