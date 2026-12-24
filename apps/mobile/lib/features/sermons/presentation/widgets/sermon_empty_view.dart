import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';

/// No sermons to list. With [onBackToRecent] the list is a chosen month:
/// it says so and offers the way back to the recent sermons. Without it,
/// nothing is published yet (or nothing matches a search), and the message
/// names no month.
class SermonEmptyView extends StatelessWidget {
  const SermonEmptyView({super.key, this.onBackToRecent});

  final VoidCallback? onBackToRecent;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final onBackToRecent = this.onBackToRecent;
    final forMonth = onBackToRecent != null;

    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 40),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 340),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Md3ExpressiveIconBadge(
                icon: Icons.graphic_eq_rounded,
                backgroundColor: colorScheme.primaryContainer,
                foregroundColor: colorScheme.onPrimaryContainer,
                shape: Md3ExpressiveBadgeShape.pill,
                size: 64,
                iconSize: 28,
              ),
              const SizedBox(height: 16),
              Text(
                forMonth ? l10n.sermonEmptyMonthTitle : l10n.sermonEmptyTitle,
                textAlign: TextAlign.center,
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                forMonth ? l10n.sermonEmptyMonthBody : l10n.sermonEmptyBody,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: colorScheme.onSurfaceVariant,
                  height: 1.45,
                ),
              ),
              if (forMonth) ...[
                const SizedBox(height: 18),
                FilledButton.tonalIcon(
                  onPressed: onBackToRecent,
                  icon: const Icon(Icons.history_rounded, size: 18),
                  label: Text(l10n.sermonBackToRecentAction),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
