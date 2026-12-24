import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/sermon.dart';
import '../../domain/sermon_focus.dart';
import '../../domain/sermon_progress_thresholds.dart';
import 'sermon_meta_line.dart';

/// A sermon in the list: reference, title, date and length, speaker, a
/// summary, and how far the member is (playing, paused or the minutes
/// listened).
class SermonCard extends StatelessWidget {
  const SermonCard({
    super.key,
    required this.sermon,
    required this.onTap,
    this.status = SermonPlaybackStatus.none,
    this.savedPosition = Duration.zero,
    this.isDownloaded = false,
    this.borderRadius,
  });

  final Sermon sermon;
  final VoidCallback onTap;

  /// Whether the player plays this sermon or holds it paused.
  final SermonPlaybackStatus status;
  final Duration savedPosition;
  final bool isDownloaded;
  final BorderRadius? borderRadius;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final summary = plainTextPreview(sermon.summary, maxLength: 92);
    final reference = sermon.primaryReference.trim();
    final radius =
        borderRadius ?? BorderRadius.circular(Md3ExpressiveTokens.outerRadius);
    final metaStyle = textTheme.labelMedium?.copyWith(
      color: colorScheme.onSurfaceVariant,
      fontWeight: FontWeight.w600,
    );
    final hasSavedProgress = SermonProgressThresholds.hasResumableProgress(
      duration: sermon.duration,
      position: savedPosition,
    );

    return Material(
      color: colorScheme.tintedCardColor,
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
              if (reference.isNotEmpty || isDownloaded) ...[
                Row(
                  children: [
                    Expanded(
                      child: Align(
                        alignment: AlignmentDirectional.centerStart,
                        child: reference.isEmpty
                            ? null
                            : _ReferenceChip(reference: reference),
                      ),
                    ),
                    if (isDownloaded)
                      Icon(
                        Icons.offline_pin_rounded,
                        size: 15,
                        color: colorScheme.primary,
                      ),
                  ],
                ),
                const SizedBox(height: 10),
              ],
              Text(
                sermon.title,
                style: textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                  color: colorScheme.onSurface,
                  height: 1.28,
                ),
              ),
              const SizedBox(height: 4),
              SermonMetaLine(
                parts: [
                  sermonDateLabel(context, sermon),
                  sermonDurationLabel(sermon),
                ],
                style: metaStyle,
              ),
              SermonMetaLine(parts: [sermon.speaker], style: metaStyle),
              if (summary.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  summary,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                    height: 1.4,
                  ),
                ),
              ],
              if (status != SermonPlaybackStatus.none || hasSavedProgress) ...[
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: hasSavedProgress
                          ? Md3ExpressiveProgressBar(
                              value:
                                  savedPosition.inMilliseconds /
                                  sermon.duration.inMilliseconds,
                              height: 5,
                            )
                          : const SizedBox.shrink(),
                    ),
                    const SizedBox(width: 10),
                    Flexible(
                      child: _ListeningLabel(
                        status: status,
                        position: savedPosition,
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
}

class _ReferenceChip extends StatelessWidget {
  const _ReferenceChip({required this.reference});

  final String reference;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colorScheme.secondaryContainer,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        child: Text(
          reference,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: colorScheme.onSecondaryContainer,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}

/// Playing, Paused, or the minutes listened so far.
class _ListeningLabel extends StatelessWidget {
  const _ListeningLabel({required this.status, required this.position});

  final SermonPlaybackStatus status;
  final Duration position;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final color = Theme.of(context).colorScheme.primary;
    final (icon, label) = switch (status) {
      SermonPlaybackStatus.playing => (
        Icons.graphic_eq_rounded,
        l10n.sermonPlayingLabel,
      ),
      SermonPlaybackStatus.paused => (
        Icons.pause_rounded,
        l10n.sermonPausedLabel,
      ),
      SermonPlaybackStatus.none => (
        null,
        l10n.sermonListenedMinutes(
          position.inMinutes < 1 ? 1 : position.inMinutes,
        ),
      ),
    };
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (icon != null) ...[
          Icon(icon, size: 15, color: color),
          const SizedBox(width: 4),
        ],
        Flexible(
          child: Text(
            label,
            style: Theme.of(context).textTheme.labelSmall
                ?.copyWith(color: color, fontWeight: FontWeight.w800),
          ),
        ),
      ],
    );
  }
}
