import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../domain/sermon.dart';

/// Shows the sermon that is playing, or the last one with resumable progress,
/// above the sermon list.
class SermonResumeBanner extends StatelessWidget {
  const SermonResumeBanner({
    super.key,
    required this.sermon,
    required this.savedPosition,
    required this.isPlaying,
    required this.onTap,
    this.livePositionListenable,
  });

  final Sermon sermon;
  final Duration savedPosition;
  final ValueListenable<Duration>? livePositionListenable;
  final bool isPlaying;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final listenable = livePositionListenable;
    if (listenable != null) {
      return ValueListenableBuilder<Duration>(
        valueListenable: listenable,
        builder: (context, livePosition, _) =>
            _buildBanner(context, livePosition),
      );
    }
    return _buildBanner(context, savedPosition);
  }

  Widget _buildBanner(BuildContext context, Duration position) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final progress = sermon.duration.inMilliseconds > 0
        ? (position.inMilliseconds / sermon.duration.inMilliseconds).clamp(
            0.0,
            1.0,
          )
        : 0.0;

    return Material(
      color: colorScheme.primaryContainer,
      borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Md3ExpressiveIconBadge(
                    icon: isPlaying
                        ? Icons.graphic_eq_rounded
                        : Icons.play_arrow_rounded,
                    backgroundColor: colorScheme.primary,
                    foregroundColor: colorScheme.onPrimary,
                    shape: Md3ExpressiveBadgeShape.pill,
                    size: 36,
                    iconSize: 20,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          sermon.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: colorScheme.onPrimaryContainer,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${sermon.speaker} · ${formatDurationClock(position)} / ${formatDurationClock(sermon.duration)}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colorScheme.onPrimaryContainer.withValues(
                              alpha: 0.8,
                            ),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Icon(
                    Icons.chevron_right_rounded,
                    color: colorScheme.onPrimaryContainer,
                  ),
                ],
              ),
              if (progress > 0) ...[
                const SizedBox(height: 10),
                Md3ExpressiveProgressBar(
                  value: progress,
                  height: 5,
                  fillColor: colorScheme.primary,
                  trackColor: colorScheme.onPrimaryContainer.withValues(
                    alpha: 0.14,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
