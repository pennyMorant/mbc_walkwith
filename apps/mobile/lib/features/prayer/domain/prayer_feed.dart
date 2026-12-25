import 'prayer_request.dart';

/// One page of a prayer list, newest first; [nextCursor] is null on the last.
class PrayerRequestPage {
  const PrayerRequestPage({required this.items, required this.nextCursor});

  final List<PrayerRequest> items;
  final String? nextCursor;
}

/// The requests other people shared, newest first, as far as they are
/// loaded.
class PrayerFeed {
  const PrayerFeed({
    required this.items,
    required this.nextCursor,
    this.isLoadingMore = false,
    this.loadMoreFailed = false,
  });

  const PrayerFeed.empty() : this(items: const [], nextCursor: null);

  PrayerFeed.firstPage(PrayerRequestPage page)
    : this(items: page.items, nextCursor: page.nextCursor);

  final List<PrayerRequest> items;
  final String? nextCursor;
  final bool isLoadingMore;
  final bool loadMoreFailed;

  bool get hasMore => nextCursor != null;

  PrayerFeed loadingMore() =>
      PrayerFeed(items: items, nextCursor: nextCursor, isLoadingMore: true);

  PrayerFeed failedToLoadMore() =>
      PrayerFeed(items: items, nextCursor: nextCursor, loadMoreFailed: true);

  PrayerFeed withNextPage(PrayerRequestPage page) {
    final ids = {for (final item in items) item.id};
    return PrayerFeed(
      items: [...items, ...page.items.where((item) => ids.add(item.id))],
      nextCursor: page.nextCursor,
    );
  }
}

/// The prayer wall, newest first: [feed] with the member's [own] requests,
/// each request once.
///
/// While the feed has further pages, own requests older than its last loaded
/// one wait for those pages: shown now, they would sit above requests that
/// load later and belong before them.
List<PrayerRequest> prayerWall({
  required List<PrayerRequest> own,
  required PrayerFeed feed,
}) {
  final loadedUntil = feed.hasMore ? feed.items.lastOrNull?.createdAt : null;
  final requests = <String, PrayerRequest>{
    for (final request in feed.items) request.id: request,
    for (final request in own)
      if (loadedUntil == null || !request.createdAt.isBefore(loadedUntil))
        request.id: request,
  };
  return requests.values.toList(growable: false)..sort((left, right) {
    final byTime = right.createdAt.compareTo(left.createdAt);
    return byTime != 0 ? byTime : right.id.compareTo(left.id);
  });
}
