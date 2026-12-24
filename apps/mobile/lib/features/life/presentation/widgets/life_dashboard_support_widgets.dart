import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../newcomers/presentation/widgets/newcomer_welcome_sheet.dart';
import '../../domain/life_post.dart';
import '../life_post_detail_presentation.dart';
import 'life_post_card.dart';

export '../../../../shared/widgets/life_empty_tab_card.dart';

class LifeTabScrollView extends StatelessWidget {
  const LifeTabScrollView({
    super.key,
    required this.storageKey,
    required this.slivers,
  });

  final PageStorageKey<String> storageKey;
  final List<Widget> slivers;

  @override
  Widget build(BuildContext context) {
    return CustomScrollView(
      key: storageKey,
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        const SliverToBoxAdapter(child: SizedBox(height: 8)),
        ...slivers,
        const SliverToBoxAdapter(child: SizedBox(height: 24)),
      ],
    );
  }
}

class LifeNewcomerActionCard extends StatelessWidget {
  const LifeNewcomerActionCard({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
      child: Card(
        color: colorScheme.secondaryContainer,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    Icons.waving_hand_outlined,
                    color: colorScheme.onSecondaryContainer,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      l10n.newcomerCardTitle,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: colorScheme.onSecondaryContainer,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                l10n.newcomerCardBody,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: colorScheme.onSecondaryContainer.withValues(
                    alpha: 0.78,
                  ),
                ),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: () => NewcomerWelcomeSheet.show(context),
                icon: const Icon(Icons.edit_note_outlined),
                label: Text(l10n.newcomerCardAction),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class LifePostSliverList extends ConsumerWidget {
  const LifePostSliverList({
    super.key,
    required this.posts,
    this.compactBody = false,
    this.showRegistrationDetails = false,
    this.showUnreadBadge = false,
  });

  final List<LifePost> posts;
  final bool compactBody;
  final bool showRegistrationDetails;
  final bool showUnreadBadge;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return SliverList.separated(
      itemCount: posts.length,
      separatorBuilder: (context, index) => const SizedBox(height: 8),
      itemBuilder: (context, index) {
        final post = posts[index];
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: LifePostCard(
            post: post,
            compactBody: compactBody,
            showRegistrationDetails: showRegistrationDetails,
            showUnreadBadge: showUnreadBadge,
            onTap: () => openLifePostDetail(context, ref, post),
          ),
        );
      },
    );
  }
}
