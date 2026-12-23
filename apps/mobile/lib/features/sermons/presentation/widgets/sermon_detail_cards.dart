import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/sermon.dart';

class SermonHeaderCard extends StatelessWidget {
  const SermonHeaderCard({
    super.key,
    required this.sermon,
    this.borderRadius,
  });

  final Sermon sermon;
  final BorderRadius? borderRadius;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final date = _formattedDate(context, sermon.date);
    final radius =
        borderRadius ?? BorderRadius.circular(Md3ExpressiveTokens.outerRadius);
    final metaParts = <String>[
      if (sermon.series.trim().isNotEmpty) sermon.series.trim(),
      if (date != null) date,
      if (sermon.duration > Duration.zero) formatDurationClock(sermon.duration),
    ];

    return Material(
      color: colorScheme.tintedCardColor,
      borderRadius: radius,
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                if (sermon.primaryReference.trim().isNotEmpty) ...[
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: colorScheme.secondaryContainer,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      child: Text(
                        sermon.primaryReference.trim(),
                        style: textTheme.labelSmall?.copyWith(
                          color: colorScheme.onSecondaryContainer,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
                if (metaParts.isNotEmpty)
                  Expanded(
                    child: Text(
                      metaParts.join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: sermon.primaryReference.trim().isNotEmpty
                          ? TextAlign.end
                          : TextAlign.start,
                      style: textTheme.labelMedium?.copyWith(
                        color: colorScheme.onSurfaceVariant,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              sermon.title,
              style: textTheme.headlineSmall?.copyWith(
                fontWeight: FontWeight.w800,
                height: 1.25,
              ),
            ),
            if (sermon.speaker.trim().isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                sermon.speaker,
                style: textTheme.bodyMedium?.copyWith(
                  color: colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class SermonSummaryCard extends StatelessWidget {
  const SermonSummaryCard({super.key, required this.sermon});

  final Sermon sermon;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                l10n.sermonSummaryTitle,
                style: textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                sermon.summary.trim(),
                style: textTheme.bodyMedium?.copyWith(
                  color: colorScheme.onSurfaceVariant,
                  height: 1.45,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

String? _formattedDate(BuildContext context, String value) {
  final parsed = DateTime.tryParse(value);
  if (parsed == null) {
    return value.trim().isEmpty ? null : value;
  }
  return formatDateOnly(context, parsed.toLocal());
}
