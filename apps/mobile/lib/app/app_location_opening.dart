import 'package:go_router/go_router.dart';

/// Opens [location] over the screen the App shows now, for an opening that
/// does not come from the screen's own navigation: a tapped notification or
/// an inbox item.
///
/// A tab is gone to: the shell that holds the tabs is always in the stack,
/// and pushing it a second time breaks the navigator. Everything open over
/// the shell closes first, by design: a notification that names a tab shows
/// the tab itself. Going there alone would close the pushed screens but keep
/// every sheet and dialog, which sit on the root navigator with the shell,
/// also one left under a pushed screen or over the tab already shown.
/// Any other screen is pushed, so back returns to where the person was,
/// sheet included, unless it is the screen shown now: a second tap on a
/// reminder while its screen is open does not stack a copy. A location no
/// route matches is gone to, which opens the first tab.
void openAppLocation(GoRouter router, String location) {
  final match = router.configuration.findMatch(Uri.parse(location));
  final first = match.matches.firstOrNull;
  if (first == null || first is ShellRouteMatch) {
    router.routerDelegate.navigatorKey.currentState?.popUntil(
      (route) => route.isFirst,
    );
    router.go(location);
    return;
  }
  if (router.state.uri.toString() == location) {
    return;
  }
  router.push(location);
}
