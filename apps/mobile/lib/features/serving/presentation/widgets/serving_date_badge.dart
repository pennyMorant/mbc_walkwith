import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../../theme/app_colors.dart';
import '../../domain/serving_assignment.dart';

class ServingDateBadge extends StatelessWidget {
  const ServingDateBadge({
    super.key,
    required this.startsAt,
    required this.backgroundColor,
    required this.foregroundColor,
  });

  final DateTime startsAt;
  final Color backgroundColor;
  final Color foregroundColor;

  @override
  Widget build(BuildContext context) {
    final localDate = startsAt.toLocal();
    final locale = Localizations.localeOf(context).toLanguageTag();
    final monthLabel = DateFormat.MMM(locale).format(localDate);
    final dayLabel = DateFormat.d(locale).format(localDate);
    final theme = Theme.of(context);

    return Container(
      constraints: const BoxConstraints(minWidth: 52, minHeight: 56),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            monthLabel,
            maxLines: 1,
            style: theme.textTheme.labelSmall?.copyWith(
              color: foregroundColor,
              fontWeight: FontWeight.w700,
            ),
          ),
          Text(
            dayLabel,
            maxLines: 1,
            style: theme.textTheme.titleLarge?.copyWith(
              color: foregroundColor,
              fontWeight: FontWeight.w800,
              height: 1.15,
            ),
          ),
        ],
      ),
    );
  }
}

(Color, Color) servingDateBadgeColors(
  ColorScheme colorScheme,
  ServingAssignmentStatus status,
) {
  return switch (status) {
    ServingAssignmentStatus.scheduled => (
      colorScheme.tertiaryContainer,
      colorScheme.onTertiaryContainer,
    ),
    ServingAssignmentStatus.confirmed => (
      colorScheme.secondaryContainer,
      colorScheme.onSecondaryContainer,
    ),
    ServingAssignmentStatus.declined || ServingAssignmentStatus.cancelled => (
      colorScheme.errorContainer,
      colorScheme.onErrorContainer,
    ),
    ServingAssignmentStatus.swapRequested || ServingAssignmentStatus.covered =>
      (colorScheme.insetSurfaceColor, colorScheme.onSurfaceVariant),
  };
}
