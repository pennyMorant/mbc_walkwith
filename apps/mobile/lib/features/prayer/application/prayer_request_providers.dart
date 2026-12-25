import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../data/prayer_repository.dart';
import '../domain/prayer_feed.dart';
import '../domain/prayer_request.dart';

/// The public prayer wall, for whoever has no member session: it does not
/// wait on the session, so it shows while the session restores.
final publicPrayerFeedProvider =
    AsyncNotifierProvider<PublicPrayerFeedNotifier, PrayerFeed>(
      PublicPrayerFeedNotifier.new,
    );

/// The prayer wall of a member: the public requests, and the ones shared
/// with members or with the member's group. Empty for a guest.
final sharedPrayerFeedProvider =
    AsyncNotifierProvider<SharedPrayerFeedNotifier, MemberScoped<PrayerFeed>>(
      SharedPrayerFeedNotifier.new,
    );

/// All of the member's own prayer requests; none for a guest.
final memberPrayerRequestsProvider =
    FutureProvider<MemberScoped<List<PrayerRequest>>>((ref) {
      final repository = ref.watch(prayerRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async =>
            session == null ? const [] : repository.fetchOwnRequests(session),
      );
    });

typedef _FetchPage = Future<PrayerRequestPage> Function(String? cursor);

/// A prayer feed that loads its first page when built and the next ones on
/// [loadMore]. Building again (a refresh, another member) starts over.
abstract class _PrayerFeedNotifier<S> extends AsyncNotifier<S> {
  /// Reads further pages of the feed in [state]: set once its first page
  /// loaded, so a refresh that fails leaves the kept feed its own.
  _FetchPage? _fetchPage;

  /// Counts the builds: a first page that arrives late, after the next build
  /// started, does not set [_fetchPage].
  int _loads = 0;

  PrayerFeed _feedOf(S value);
  S _withFeed(S value, PrayerFeed feed);

  Future<PrayerFeed> _loadFirstPage(int load, _FetchPage fetchPage) async {
    final feed = PrayerFeed.firstPage(await fetchPage(null));
    if (load == _loads) {
      _fetchPage = fetchPage;
    }
    return feed;
  }

  /// Loads the next page, if there is one. A failure keeps what is loaded
  /// and is on the feed ([PrayerFeed.loadMoreFailed]); calling again retries.
  Future<void> loadMore() async {
    final value = state.value;
    final fetchPage = _fetchPage;
    if (value == null || fetchPage == null || state.isLoading) {
      return;
    }
    final feed = _feedOf(value);
    final cursor = feed.nextCursor;
    if (cursor == null || feed.isLoadingMore) {
      return;
    }
    final errorReporter = ref.read(appErrorReporterProvider);
    final loading = _withFeed(value, feed.loadingMore());
    state = AsyncData(loading);
    PrayerFeed result;
    try {
      final page = await fetchPage(cursor);
      if (page.nextCursor == cursor) {
        throw const FormatException('nextCursor must move to the next page.');
      }
      result = feed.withNextPage(page);
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading more prayer requests',
      );
      result = feed.failedToLoadMore();
    }
    // A refresh that finished meanwhile replaced the feed the page belongs
    // to. One that is running or failed still shows it.
    if (ref.mounted && identical(state.value, loading)) {
      state = AsyncData(_withFeed(value, result));
    }
  }
}

class PublicPrayerFeedNotifier extends _PrayerFeedNotifier<PrayerFeed> {
  @override
  Future<PrayerFeed> build() {
    final repository = ref.watch(prayerRepositoryProvider);
    return _loadFirstPage(
      ++_loads,
      (cursor) => repository.fetchPublicRequests(cursor: cursor),
    );
  }

  @override
  PrayerFeed _feedOf(PrayerFeed value) => value;

  @override
  PrayerFeed _withFeed(PrayerFeed value, PrayerFeed feed) => feed;
}

class SharedPrayerFeedNotifier
    extends _PrayerFeedNotifier<MemberScoped<PrayerFeed>> {
  @override
  Future<MemberScoped<PrayerFeed>> build() {
    final load = ++_loads;
    final repository = ref.watch(prayerRepositoryProvider);
    return loadForCurrentMember(
      ref,
      (session) async => session == null
          ? const PrayerFeed.empty()
          : _loadFirstPage(
              load,
              (cursor) =>
                  repository.fetchSharedRequests(session, cursor: cursor),
            ),
    );
  }

  @override
  PrayerFeed _feedOf(MemberScoped<PrayerFeed> value) => value.value;

  @override
  MemberScoped<PrayerFeed> _withFeed(
    MemberScoped<PrayerFeed> value,
    PrayerFeed feed,
  ) => MemberScoped(value.accountKey, feed);
}
