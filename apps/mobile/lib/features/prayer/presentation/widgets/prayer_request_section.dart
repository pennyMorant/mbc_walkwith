import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/member_session_repository.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/app_state_card.dart';
import '../../../../shared/widgets/load_more_button.dart';
import '../../application/prayer_request_providers.dart';
import '../../domain/prayer_feed.dart';
import '../../domain/prayer_request.dart';
import 'prayer_request_card.dart';

/// The prayer wall: the feed of the public (for a guest) or shared (for a
/// member) requests together with the member's own.
class PrayerRequestSection extends ConsumerWidget {
  const PrayerRequestSection({
    super.key,
    required this.feedAsync,
    required this.ownRequestsAsync,
    required this.memberSession,
  });

  final AsyncValue<PrayerFeed> feedAsync;
  final AsyncValue<List<PrayerRequest>> ownRequestsAsync;
  final MemberSession? memberSession;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final feed = feedAsync.value ?? const PrayerFeed.empty();
    final ownRequests = ownRequestsAsync.value ?? const <PrayerRequest>[];
    final ownIds = {for (final request in ownRequests) request.id};
    final requests = prayerWall(own: ownRequests, feed: feed);
    final isLoading = feedAsync.isLoading || ownRequestsAsync.isLoading;
    final hasPartialError = feedAsync.hasError || ownRequestsAsync.hasError;

    if (isLoading && requests.isEmpty) {
      return const AppSkeletonCardList(
        itemCount: 2,
        padding: EdgeInsets.fromLTRB(20, 0, 20, 16),
      );
    }

    if (requests.isEmpty && hasPartialError) {
      return AppStateCard(
        title: l10n.prayerTitle,
        body: l10n.sectionLoadError,
        action: TextButton.icon(
          onPressed: () => _retry(ref),
          icon: const Icon(Icons.refresh),
          label: Text(l10n.retryAction),
        ),
      );
    }

    if (requests.isEmpty) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Text(l10n.prayerEmptyBody),
          ),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
      child: Column(
        children: [
          if (isLoading) ...[
            const LinearProgressIndicator(),
            const SizedBox(height: 12),
          ],
          if (hasPartialError) ...[
            _PrayerPartialErrorNotice(onRetry: () => _retry(ref)),
            const SizedBox(height: 12),
          ],
          for (final request in requests) ...[
            PrayerRequestCard(
              request: request,
              isMine: ownIds.contains(request.id),
            ),
            const SizedBox(height: 8),
          ],
          if (feed.hasMore)
            LoadMoreButton(
              isLoading: feed.isLoadingMore,
              failed: feed.loadMoreFailed,
              onPressed: () => _loadMore(ref),
            ),
        ],
      ),
    );
  }

  void _loadMore(WidgetRef ref) {
    if (memberSession == null) {
      ref.read(publicPrayerFeedProvider.notifier).loadMore();
    } else {
      ref.read(sharedPrayerFeedProvider.notifier).loadMore();
    }
  }

  /// Public requests do not wait on the session; the member's do.
  void _retry(WidgetRef ref) {
    if (memberSession == null) {
      ref.invalidate(publicPrayerFeedProvider);
      return;
    }
    retryAfterSessionError(ref, sharedPrayerFeedProvider);
    ref.invalidate(memberPrayerRequestsProvider);
  }
}

class _PrayerPartialErrorNotice extends StatelessWidget {
  const _PrayerPartialErrorNotice({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    return Material(
      color: colorScheme.errorContainer,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 8, 10),
        child: Row(
          children: [
            Expanded(
              child: Text(
                l10n.sectionLoadError,
                style: TextStyle(color: colorScheme.onErrorContainer),
              ),
            ),
            IconButton(
              onPressed: onRetry,
              tooltip: l10n.retryAction,
              color: colorScheme.onErrorContainer,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
      ),
    );
  }
}
