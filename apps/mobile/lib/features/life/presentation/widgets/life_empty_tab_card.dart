import 'package:flutter/material.dart';

import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

class LifeEmptyTabCard extends StatelessWidget {
  const LifeEmptyTabCard({
    super.key,
    required this.body,
    this.title,
    this.action,
    this.icon = Icons.event_note_outlined,
    this.compact = false,
    this.actionLabel,
    this.onAction,
  });

  final String? title;
  final String body;
  final Widget? action;
  final IconData icon;
  final bool compact;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    if (action == null) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
        child: Md3ExpressiveEmptyCard(
          icon: icon,
          title: title ?? body,
          body: title == null ? '' : body,
          actionLabel: actionLabel,
          onAction: onAction,
          compact: compact,
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: colorScheme.tintedCardColor,
          borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
          border: Border.all(color: colorScheme.subtleOutline),
        ),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Md3ExpressiveIconBadge(
                icon: icon,
                backgroundColor: colorScheme.secondaryContainer,
                foregroundColor: colorScheme.onSecondaryContainer,
                size: 42,
                iconSize: 20,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (title != null) ...[
                      Text(
                        title!,
                        style: theme.textTheme.titleSmall?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 2),
                    ],
                    Text(
                      body,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              action!,
            ],
          ),
        ),
      ),
    );
  }
}
