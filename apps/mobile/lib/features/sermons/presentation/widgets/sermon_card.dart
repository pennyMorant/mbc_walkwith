import 'package:flutter/material.dart';

import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/sermon.dart';

class SermonCard extends StatelessWidget {
  const SermonCard({
    super.key,
    required this.sermon,
    required this.selected,
    required this.onTap,
    this.savedPosition = Duration.zero,
    this.isDownloaded = false,
    this.borderRadius,
  });

  final Sermon sermon;
  final bool selected;
  final VoidCallback onTap;
  final Duration savedPosition;
  final bool isDownloaded;
  final BorderRadius? borderRadius;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final summary = plainTextPreview(sermon.summary, maxLength: 92);
    final date = _formattedDate(context);
    final radius =
        borderRadius ?? BorderRadius.circular(Md3ExpressiveTokens.outerRadius);
    final metaParts = <String>[
      if (date != null) date,
      if (sermon.speaker.trim().isNotEmpty) sermon.speaker.trim(),
      if (sermon.duration > Duration.zero) formatDurationClock(sermon.duration),
    ];
    final onSurface = selected
        ? colorScheme.onSecondaryContainer
        : colorScheme.onSurface;
    final onVariant = selected
        ? colorScheme.onSecondaryContainer.withValues(alpha: 0.78)
        : colorScheme.onSurfaceVariant;

    return Material(
      color: selected
          ? colorScheme.secondaryContainer
          : colorScheme.tintedCardColor,
      borderRadius: radius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: radius,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 15, 16, 15),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  if (sermon.primaryReference.trim().isNotEmpty) ...[
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: selected
                            ? colorScheme.primary.withValues(alpha: 0.14)
                            : colorScheme.secondaryContainer,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 3,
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
                  Expanded(
                    child: Text(
                      metaParts.join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: sermon.primaryReference.trim().isNotEmpty
                          ? TextAlign.end
                          : TextAlign.start,
                      style: textTheme.labelMedium?.copyWith(
                        color: onVariant,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  if (isDownloaded) ...[
                    const SizedBox(width: 6),
                    Icon(
                      Icons.offline_pin_rounded,
                      size: 15,
                      color: selected
                          ? colorScheme.onSecondaryContainer
                          : colorScheme.primary,
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 10),
              Text(
                sermon.title,
                style: textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                  color: onSurface,
                  height: 1.28,
                ),
              ),
              if (summary.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  summary,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.bodyMedium?.copyWith(
                    color: onVariant,
                    height: 1.4,
                  ),
                ),
              ],
              if (_hasSavedProgress) ...[
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Md3ExpressiveProgressBar(
                        value:
                            savedPosition.inMilliseconds /
                            sermon.duration.inMilliseconds,
                        height: 5,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Text(
                      '${formatDurationClock(savedPosition)} / ${formatDurationClock(sermon.duration)}',
                      style: textTheme.labelSmall?.copyWith(
                        color: selected
                            ? colorScheme.onSecondaryContainer
                            : colorScheme.primary,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  bool get _hasSavedProgress {
    if (sermon.duration.inMilliseconds <= 0) {
      return false;
    }
    if (savedPosition <= const Duration(seconds: 5)) {
      return false;
    }
    return savedPosition < sermon.duration - const Duration(seconds: 15);
  }

  String? _formattedDate(BuildContext context) {
    final parsed = DateTime.tryParse(sermon.date);
    if (parsed == null) {
      return sermon.date.trim().isEmpty ? null : sermon.date;
    }
    return formatDateOnly(context, parsed.toLocal());
  }
}
