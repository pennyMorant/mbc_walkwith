import 'package:go_router/go_router.dart';

/// Opens [location] over the screen the App shows now, for an opening that
/// does not come from the screen's own navigation: a tapped notification or
/// an inbox item.
///
/// A tab is gone to: the shell that holds the tabs is always in the stack,
/// and pushing it a second time breaks the navigator. Any other screen is
/// pushed, so back returns to where the person was. A location no route
/// matches is gone to, which opens the first tab.
void openAppLocation(GoRouter router, String location) {
  final match = router.configuration.findMatch(Uri.parse(location));
  final first = match.matches.firstOrNull;
  if (first == null || first is ShellRouteMatch) {
    router.go(location);
    return;
  }
  router.push(location);
}
