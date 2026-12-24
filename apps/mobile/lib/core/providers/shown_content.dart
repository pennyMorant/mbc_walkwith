import 'package:flutter_riverpod/flutter_riverpod.dart';

/// What a screen shows for a provider's state: the content whenever there is
/// some to show, the error only when there is none, and loading otherwise.
///
/// Riverpod keeps a provider's last value while it loads again (a refresh, a
/// new App language, the automatic retries of a failed load) and after that
/// load fails. Content on screen stays through all of these, so a failed
/// refresh (offline, for example) never replaces it with an error view; a
/// failed pull to refresh says in a SnackBar that the screen shows what was
/// loaded before (`AppRefreshIndicator`). A failed load that Riverpod retries
/// is an `AsyncLoading` holding the error: without content it shows loading
/// until the retries give up, not the error card.
///
/// [content] is what to show, as a one-element record so that null content
/// (no guide, no bulletin) still counts; null when there is nothing to show.
/// [state] gives the error or loading in that case. The result carries
/// nothing else, so `.value`, `.when` and `.whenData` on it read only what
/// it shows.
AsyncValue<T> shownContent<T>(AsyncValue<Object?> state, (T,)? content) {
  return switch ((content, state)) {
    ((final T value,), _) => AsyncData(value),
    (null, AsyncError(:final error, :final stackTrace)) => AsyncError(
      error,
      stackTrace,
    ),
    _ => AsyncLoading<T>(),
  };
}

/// Public content: the same for every guest and member (sermons, discussion
/// guides, recommendations). Data that belongs to whoever uses the App reads
/// `memberStateFor` (`core/identity/member_scoped_value.dart`) instead.
extension ShownPublicContent<T> on AsyncValue<T> {
  /// This state as a screen shows it ([shownContent]): its value whenever it
  /// has one, kept or not.
  AsyncValue<T> get shown =>
      shownContent(this, hasValue ? (requireValue,) : null);
}
