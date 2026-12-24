import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/app_state_card.dart';
import '../../domain/life_post.dart';
import 'life_dashboard_support_widgets.dart';

class LifePostFeedSliver extends StatelessWidget {
  const LifePostFeedSliver({
    super.key,
    required this.postsAsync,
    required this.onRetry,
    required this.emptyBody,
    required this.showEmpty,
    this.compactBody = false,
    this.showRegistrationDetails = false,
    this.showUnreadBadge = false,
    this.compactEmpty = false,
    this.emptyActionLabel,
    this.onEmptyAction,
  });

  final AsyncValue<List<LifePost>> postsAsync;
  final VoidCallback onRetry;
  final String emptyBody;
  final bool showEmpty;
  final bool compactBody;
  final bool showRegistrationDetails;
  final bool showUnreadBadge;
  final bool compactEmpty;
  final String? emptyActionLabel;
  final VoidCallback? onEmptyAction;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return postsAsync.when(
      loading: () => const SliverToBoxAdapter(
        child: AppSkeletonCardList(
          itemCount: 2,
          padding: EdgeInsets.fromLTRB(20, 8, 20, 16),
        ),
      ),
      error: (error, stackTrace) => SliverToBoxAdapter(
        child: AppStateCard(
          body: l10n.lifeSectionLoadError,
          icon: Icons.cloud_off_outlined,
          compact: true,
          action: FilledButton.tonal(
            onPressed: onRetry,
            style: FilledButton.styleFrom(
              minimumSize: const Size(0, 36),
              padding: const EdgeInsets.symmetric(horizontal: 14),
            ),
            child: Text(l10n.retryAction),
          ),
        ),
      ),
      data: (posts) {
        if (posts.isEmpty) {
          return showEmpty
              ? SliverToBoxAdapter(
                  child: AppStateCard(
                    body: emptyBody,
                    compact: compactEmpty,
                    actionLabel: emptyActionLabel,
                    onAction: onEmptyAction,
                  ),
                )
              : const SliverToBoxAdapter(child: SizedBox.shrink());
        }
        return LifePostSliverList(
          posts: posts,
          compactBody: compactBody,
          showRegistrationDetails: showRegistrationDetails,
          showUnreadBadge: showUnreadBadge,
        );
      },
    );
  }
}
