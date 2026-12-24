import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../domain/reading_plan_session.dart';

class ReadingPlanSessionBanner extends StatelessWidget {
  const ReadingPlanSessionBanner({
    super.key,
    required this.title,
    required this.onBackToPlan,
    this.session,
    this.isCompleted = false,
    this.isCompleting = false,
    this.onNextReference,
    this.onCompleteDay,
    this.onRetry,
  });

  final String title;
  final VoidCallback onBackToPlan;
  final ReadingPlanSessionContext? session;
  final bool isCompleted;
  final bool isCompleting;
  final VoidCallback? onNextReference;
  final VoidCallback? onCompleteDay;

  /// Loads the plans again after they failed to load; while set, the banner
  /// says so and offers it in place of the day's check-in.
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final currentSession = session;
    final showsRetry =
        onNextReference == null && !isCompleted && onRetry != null;
    final subtitle = showsRetry
        ? l10n.readingPlanLoadErrorTitle
        : currentSession != null && currentSession.hasReferences
        ? l10n.readingPlanSessionProgressLabel(
            currentSession.dayNumber,
            currentSession.safeIndex + 1,
            currentSession.references.length,
          )
        : null;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
      child: Material(
        color: colorScheme.tertiaryContainer,
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(
            children: [
              InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: onBackToPlan,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 4,
                    vertical: 2,
                  ),
                  child: Icon(
                    Icons.event_note_outlined,
                    size: 18,
                    color: colorScheme.onTertiaryContainer,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: InkWell(
                  borderRadius: BorderRadius.circular(8),
                  onTap: onBackToPlan,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.labelMedium?.copyWith(
                          color: colorScheme.onTertiaryContainer,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      if (subtitle != null)
                        Text(
                          subtitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colorScheme.onTertiaryContainer.withValues(
                              alpha: 0.82,
                            ),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 8),
              if (onNextReference != null)
                FilledButton.tonal(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                  ),
                  onPressed: onNextReference,
                  child: Text(l10n.readingPlanNextPassageAction),
                )
              else if (isCompleted)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.check_circle_rounded,
                      size: 18,
                      color: colorScheme.primary,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      l10n.readingPlanCompletedBadge,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: colorScheme.onTertiaryContainer,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                )
              else if (showsRetry)
                FilledButton.tonal(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                  ),
                  onPressed: onRetry,
                  child: Text(l10n.retryAction),
                )
              else if (onCompleteDay != null)
                FilledButton(
                  style: FilledButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                  ),
                  onPressed: isCompleting ? null : onCompleteDay,
                  child: isCompleting
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Text(l10n.readingPlanCompleteTodayAction),
                )
              else
                IconButton(
                  visualDensity: VisualDensity.compact,
                  onPressed: onBackToPlan,
                  icon: Icon(
                    Icons.chevron_left_rounded,
                    size: 18,
                    color: colorScheme.onTertiaryContainer,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
