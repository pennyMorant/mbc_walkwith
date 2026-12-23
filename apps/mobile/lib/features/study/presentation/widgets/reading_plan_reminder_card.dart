import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../application/reading_plan_reminder_controller.dart';

class ReadingPlanReminderCard extends ConsumerWidget {
  const ReadingPlanReminderCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final reminder = ref.watch(readingPlanReminderProvider);
    final controller = ref.read(readingPlanReminderProvider.notifier);

    return Material(
      color: colorScheme.tintedCardColor,
      borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 12, 12),
        child: Row(
          children: [
            Md3ExpressiveIconBadge(
              icon: Icons.notifications_active_outlined,
              backgroundColor: colorScheme.tertiaryContainer,
              foregroundColor: colorScheme.onTertiaryContainer,
              shape: Md3ExpressiveBadgeShape.squircle,
              size: 36,
              iconSize: 19,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l10n.readingPlanReminderTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 2),
                  InkWell(
                    borderRadius: BorderRadius.circular(6),
                    onTap: () async {
                      final picked = await showTimePicker(
                        context: context,
                        initialTime: TimeOfDay(
                          hour: reminder.hour,
                          minute: reminder.minute,
                        ),
                      );
                      if (picked != null && context.mounted) {
                        await _applyChange(
                          context,
                          controller.setTime(
                            hour: picked.hour,
                            minute: picked.minute,
                            notificationTitle: l10n.readingPlanReminderTitle,
                            notificationBody:
                                l10n.readingPlanReminderNotificationBody,
                          ),
                        );
                      }
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Text(
                        reminder.enabled
                            ? l10n.readingPlanReminderTimeLabel(
                                reminder.formattedTime,
                              )
                            : l10n.readingPlanReminderDisabledBody,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: reminder.enabled
                              ? colorScheme.primary
                              : colorScheme.onSurfaceVariant,
                          fontWeight: reminder.enabled
                              ? FontWeight.w700
                              : FontWeight.w500,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Switch.adaptive(
              value: reminder.enabled,
              onChanged: (enabled) {
                unawaited(
                  _applyChange(
                    context,
                    controller.setEnabled(
                      enabled: enabled,
                      notificationTitle: l10n.readingPlanReminderTitle,
                      notificationBody:
                          l10n.readingPlanReminderNotificationBody,
                    ),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  /// The controller keeps the saved choice and reports a reminder the device
  /// could not schedule; the member is told it did not take effect.
  Future<void> _applyChange(BuildContext context, Future<void> change) async {
    try {
      await change;
    } catch (_) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(AppLocalizations.of(context)!.readingPlanActionError),
        ),
      );
    }
  }
}
