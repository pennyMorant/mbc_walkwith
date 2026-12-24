import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../reading_plans/application/reading_plan_progress.dart';
import '../../application/study_reading_plans_provider.dart';
import '../../../reading_plans/application/reading_plan_providers.dart';
import 'study_quick_tile.dart';

/// The Study home's reading plan tile: the first plan in progress and how
/// far it is, an invitation to find one when none is, or, when the plans
/// failed to load, the failure and a retry instead of either.
class StudyReadingPlanTile extends ConsumerWidget {
  const StudyReadingPlanTile({
    super.key,
    required this.borderRadius,
    required this.onOpenReadingPlans,
  });

  final BorderRadius borderRadius;
  final VoidCallback onOpenReadingPlans;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final plansAsync = ref.watch(studyReadingPlansProvider);

    var subtitle = '';
    String? badge;
    double? progress;
    var onTap = onOpenReadingPlans;
    if (plansAsync.hasError) {
      subtitle = l10n.readingPlanLoadErrorTitle;
      badge = l10n.retryAction;
      // A failed session restore is restored again, not awaited again.
      onTap = () =>
          retryAfterSessionError(ref, activeReadingPlanAssignmentsProvider);
    } else if (plansAsync.value case final plans?) {
      if (plans.isEmpty) {
        subtitle = l10n.readingPlanBrowseAction;
      } else {
        final lead = plans.first;
        final fraction = ref.watch(readingPlanProgressProvider(lead)).fraction;
        subtitle = lead.planTitle;
        badge = '${(fraction * 100).round()}%';
        progress = fraction;
      }
    }

    return StudyQuickTile(
      borderRadius: borderRadius,
      icon: Icons.event_note_outlined,
      badgeBg: colorScheme.tertiaryContainer,
      badgeFg: colorScheme.onTertiaryContainer,
      badgeShape: Md3ExpressiveBadgeShape.leaf,
      title: l10n.mineReadingPlansTitle,
      subtitle: subtitle,
      trailingBadge: badge,
      progress: progress,
      onTap: onTap,
    );
  }
}
