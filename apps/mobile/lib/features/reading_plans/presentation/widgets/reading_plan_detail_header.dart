import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../domain/reading_plan.dart';

/// Title, description, length and progress of a plan, with the start
/// action, at the top of the reading plan detail sheet.
class ReadingPlanDetailHeader extends StatelessWidget {
  const ReadingPlanDetailHeader({
    super.key,
    required this.plan,
    required this.completedCount,
    required this.showStartAction,
    required this.starting,
    required this.onStart,
  });

  final ReadingPlan plan;

  /// Days completed, or null when the member has not started the plan.
  final int? completedCount;
  final bool showStartAction;
  final bool starting;
  final VoidCallback onStart;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final completedCount = this.completedCount;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Center(
          child: Container(
            width: 36,
            height: 4,
            margin: const EdgeInsets.only(bottom: 16),
            decoration: BoxDecoration(
              color: colorScheme.outlineVariant,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ),
        Text(
          plan.title,
          style: Theme.of(context).textTheme.headlineSmall
              ?.copyWith(fontWeight: FontWeight.w800),
        ),
        if (plan.description.trim().isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
            plan.description,
            style: Theme.of(context).textTheme.bodyMedium
                ?.copyWith(color: colorScheme.onSurfaceVariant, height: 1.35),
          ),
        ],
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            AppChip(
              icon: Icons.calendar_month_outlined,
              label: l10n.readingPlanDaysLabel(plan.durationDays),
              selected: true,
            ),
            if (completedCount != null)
              AppChip(
                icon: Icons.done_all_outlined,
                label: l10n.readingPlanProgressLabel(
                  completedCount,
                  plan.durationDays,
                ),
              ),
          ],
        ),
        const SizedBox(height: 14),
        if (showStartAction)
          AppButton(
            label: l10n.readingPlanStartAction,
            icon: Icons.playlist_add_check_circle_outlined,
            variant: AppButtonVariant.filled,
            loading: starting,
            onPressed: onStart,
          ),
        const SizedBox(height: 12),
      ],
    );
  }
}
