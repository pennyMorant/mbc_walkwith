import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';

class ReadingPlanCollectionEmptyState extends StatelessWidget {
  const ReadingPlanCollectionEmptyState({
    super.key,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Md3ExpressiveEmptyCard(
      icon: Icons.event_note_outlined,
      title: l10n.mineReadingPlansTitle,
      body: message,
      actionLabel: actionLabel,
      actionIcon: Icons.playlist_add_rounded,
      badgeShape: Md3ExpressiveBadgeShape.leaf,
      onAction: onAction,
    );
  }
}

class ReadingPlanCollectionErrorState extends StatelessWidget {
  const ReadingPlanCollectionErrorState({super.key, required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: Md3ExpressiveEmptyCard(
            icon: Icons.cloud_off_outlined,
            title: l10n.mineReadingPlansTitle,
            body: l10n.readingPlanLoadErrorBody,
            actionLabel: l10n.retryAction,
            actionIcon: Icons.refresh_rounded,
            onAction: onRetry,
          ),
        ),
      ),
    );
  }
}
