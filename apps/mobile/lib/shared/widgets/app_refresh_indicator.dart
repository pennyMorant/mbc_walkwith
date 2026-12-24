import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/diagnostics/app_error_reporter.dart';
import '../../core/diagnostics/unexpected_error_reporting.dart';
import '../../l10n/app_localizations.dart';

/// Pull to refresh for every App screen.
///
/// [RefreshIndicator] drops the future [onRefresh] returns once it completes,
/// so a refresh that fails (offline, for example) would surface as an
/// uncaught error. The refreshed providers already hold that failure: a
/// screen without content shows its error view, and a screen with content
/// keeps it (`shownContent`). So that the member does not take kept content
/// for fresh, a failed pull on a screen that still shows content says so in
/// a SnackBar, once per pull. Only a pull does: a refresh the App starts
/// itself (a new App language, another account, a provider retry) never
/// runs [onRefresh] here.
///
/// A failure is still reported with `reportUnlessExpected`: backend answers
/// and network failures are expected, and a provider failure
/// `ProviderFailureReporter` already reported is the same error object, so
/// only a failure nothing else reported, such as a broken refresh action,
/// adds a report. Screens use this widget instead of [RefreshIndicator]
/// (`check:sdk-boundaries`).
class AppRefreshIndicator extends ConsumerStatefulWidget {
  const AppRefreshIndicator({
    super.key,
    required this.onRefresh,
    required this.showsContent,
    required this.child,
    this.triggerMode = RefreshIndicatorTriggerMode.onEdge,
    this.notificationPredicate = defaultScrollNotificationPredicate,
    this.adaptive = false,
  });

  final Future<void> Function() onRefresh;

  /// Whether the screen shows content loaded from what [onRefresh]
  /// refreshes, rather than only its error or loading views: the shown state
  /// (`shown`, `memberStateFor`) of a section has a value. An indicator built
  /// only around loaded content passes true; one that also wraps the error
  /// view passes whether a section shows content.
  ///
  /// Read in the frame after a pull failed, once the screen shows what it
  /// keeps: a screen that replaced its content with the error view, or
  /// removed this indicator with it, gets no hint.
  final bool showsContent;

  final Widget child;
  final RefreshIndicatorTriggerMode triggerMode;
  final ScrollNotificationPredicate notificationPredicate;

  /// Uses the platform's indicator, as [RefreshIndicator.adaptive] does.
  final bool adaptive;

  @override
  ConsumerState<AppRefreshIndicator> createState() =>
      _AppRefreshIndicatorState();
}

class _AppRefreshIndicatorState extends ConsumerState<AppRefreshIndicator> {
  /// The kept-content hint is on screen: pulling again while it shows adds
  /// no second one behind it.
  bool _hintShowing = false;

  Future<void> _refresh() async {
    // Read before the await: the screen can close while it refreshes.
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await widget.onRefresh();
    } catch (error, stack) {
      // Any failure: the screen shows it, with its error view or with the
      // content it keeps and the hint below. Only what nothing else
      // explains is reported.
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'refreshing a screen',
      );
      unawaited(_hintIfContentKept());
    }
  }

  Future<void> _hintIfContentKept() async {
    // The refreshed providers hold the failure now; the next frame shows
    // what the screen keeps.
    await WidgetsBinding.instance.endOfFrame;
    if (!mounted || !widget.showsContent || _hintShowing) {
      return;
    }
    _hintShowing = true;
    final hint = ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          AppLocalizations.of(context)!.refreshFailedShowingEarlierContent,
        ),
      ),
    );
    await hint.closed;
    _hintShowing = false;
  }

  @override
  Widget build(BuildContext context) {
    if (widget.adaptive) {
      return RefreshIndicator.adaptive(
        onRefresh: _refresh,
        triggerMode: widget.triggerMode,
        notificationPredicate: widget.notificationPredicate,
        child: widget.child,
      );
    }
    return RefreshIndicator(
      onRefresh: _refresh,
      triggerMode: widget.triggerMode,
      notificationPredicate: widget.notificationPredicate,
      child: widget.child,
    );
  }
}
