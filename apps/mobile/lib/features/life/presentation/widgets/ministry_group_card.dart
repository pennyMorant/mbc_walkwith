import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/ministry_group.dart';

class MinistryGroupCard extends StatelessWidget {
  const MinistryGroupCard({
    super.key,
    required this.group,
    required this.isSubmitting,
    required this.onApply,
    this.onWithdraw,
    this.onOpen,
    this.descriptionMaxLines = 2,
  });

  final MinistryGroup group;
  final bool isSubmitting;
  final VoidCallback? onApply;
  final VoidCallback? onWithdraw;
  final VoidCallback? onOpen;
  final int? descriptionMaxLines;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final status = _statusLabel(l10n, group);
    final capacityRatio = group.capacity == null || group.capacity! <= 0
        ? null
        : (group.memberCount / group.capacity!).clamp(0.0, 1.0);
    final scheduleText = group.meetingTime.isEmpty
        ? l10n.lifePostScheduleTbd
        : group.meetingTime;

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: colorScheme.primaryContainer,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Icon(
                      Icons.groups_outlined,
                      color: colorScheme.onPrimaryContainer,
                      size: 22,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          group.name,
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        if (group.leaderName.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              group.leaderName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  if (status != null) ...[
                    const SizedBox(width: 8),
                    AppChip(
                      icon: Icons.verified_outlined,
                      label: status,
                      selected: true,
                    ),
                  ],
                ],
              ),
              if (group.description.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(
                  group.description,
                  maxLines: descriptionMaxLines,
                  overflow: descriptionMaxLines == null
                      ? TextOverflow.visible
                      : TextOverflow.ellipsis,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  color: colorScheme.insetSurfaceColor,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Wrap(
                  spacing: 16,
                  runSpacing: 8,
                  children: [
                    _InlineMeta(
                      icon: Icons.schedule_outlined,
                      label: scheduleText,
                    ),
                    if (group.location.isNotEmpty)
                      _InlineMeta(
                        icon: Icons.place_outlined,
                        label: group.location,
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Icon(
                    Icons.people_outline,
                    size: 16,
                    color: colorScheme.onSurfaceVariant,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      group.capacity == null
                          ? l10n.groupMemberCount(group.memberCount)
                          : l10n.groupMemberCapacity(
                              group.memberCount,
                              group.capacity!,
                            ),
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: colorScheme.onSurfaceVariant,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  if (onOpen != null)
                    Icon(
                      Icons.chevron_right_rounded,
                      size: 18,
                      color: colorScheme.onSurfaceVariant,
                    ),
                ],
              ),
              if (capacityRatio != null) ...[
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: capacityRatio,
                    minHeight: 6,
                    backgroundColor: colorScheme.insetSurfaceColor,
                    color: group.isFull
                        ? colorScheme.error
                        : colorScheme.primary,
                  ),
                ),
              ],
              const SizedBox(height: 14),
              AppButton(
                onPressed: _action(group),
                icon: group.hasSubmittedApplication
                    ? Icons.cancel_outlined
                    : Icons.person_add_alt_1_outlined,
                label: _actionLabel(l10n, group),
                loading: isSubmitting,
                variant: group.hasSubmittedApplication
                    ? AppButtonVariant.tonal
                    : AppButtonVariant.filled,
              ),
            ],
          ),
        ),
      ),
    );
  }

  VoidCallback? _action(MinistryGroup group) {
    if (isSubmitting || group.isMember) {
      return null;
    }
    if (group.hasSubmittedApplication) {
      return onWithdraw;
    }
    return group.canApply ? onApply : null;
  }
}

class _InlineMeta extends StatelessWidget {
  const _InlineMeta({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: colorScheme.onSurfaceVariant),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            label,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: colorScheme.onSurface,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}

String _actionLabel(AppLocalizations l10n, MinistryGroup group) {
  if (group.isMember) {
    return l10n.groupAlreadyMember;
  }
  if (group.hasSubmittedApplication) {
    return l10n.groupWithdrawAction;
  }
  if (group.isFull) {
    return l10n.groupCapacityFull;
  }
  return l10n.groupApplyAction;
}

String? _statusLabel(AppLocalizations l10n, MinistryGroup group) {
  if (group.isMember) {
    return l10n.groupAlreadyMember;
  }
  if (group.hasSubmittedApplication) {
    return l10n.groupApplicationSubmitted;
  }
  return null;
}
