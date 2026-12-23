import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../theme/app_colors.dart';
import '../../application/player/sermon_sleep_timer.dart';
import '../../data/local/sermon_audio_cache_manager.dart';
import '../../domain/sermon.dart';
import 'sermon_audio_status_pill.dart';

class SermonPlayerView extends StatelessWidget {
  const SermonPlayerView({
    super.key,
    required this.sermon,
    required this.speed,
    required this.position,
    required this.duration,
    required this.loadedUrl,
    required this.loadError,
    required this.isPlaying,
    required this.isBuffering,
    required this.isLoadingSource,
    required this.onSeekToProgress,
    required this.onRetryLoad,
    required this.onRewind,
    required this.onForward,
    required this.onTogglePlayback,
    required this.onSpeedPressed,
    this.downloadState = const SermonAudioDownloadState.notDownloaded(),
    this.sleepTimerState = const SermonSleepTimerState.off(),
    this.onDownloadPressed,
    this.onSleepTimerPressed,
    this.borderRadius,
  });

  final Sermon sermon;
  final double speed;
  final Duration position;
  final Duration duration;
  final String? loadedUrl;
  final String? loadError;
  final bool isPlaying;
  final bool isBuffering;
  final bool isLoadingSource;
  final ValueChanged<double> onSeekToProgress;
  final VoidCallback onRetryLoad;
  final VoidCallback onRewind;
  final VoidCallback onForward;
  final VoidCallback onTogglePlayback;
  final VoidCallback onSpeedPressed;
  final SermonAudioDownloadState downloadState;
  final SermonSleepTimerState sleepTimerState;
  final VoidCallback? onDownloadPressed;
  final VoidCallback? onSleepTimerPressed;
  final BorderRadius? borderRadius;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final hasAudio = sermon.hasAudio;
    final canSeek = hasAudio && loadedUrl != null && loadError == null;
    final progressValue = _progressValue(hasAudio: hasAudio);

    final content = Padding(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: SermonAudioStatusPill(
                    label: _audioStatusLabel(l10n, hasAudio: hasAudio),
                    icon: _audioStatusIcon(hasAudio: hasAudio),
                    color: _audioStatusColor(colorScheme, hasAudio: hasAudio),
                  ),
                ),
              ),
              if (hasAudio && onSleepTimerPressed != null) ...[
                const SizedBox(width: 4),
                _SleepTimerButton(
                  state: sleepTimerState,
                  tooltip: l10n.sermonSleepTimerTitle,
                  onPressed: onSleepTimerPressed!,
                ),
              ],
              if (hasAudio && onDownloadPressed != null) ...[
                const SizedBox(width: 2),
                _DownloadAudioButton(
                  state: downloadState,
                  downloadTooltip: l10n.sermonOfflineDownloadTooltip,
                  cancelTooltip: l10n.sermonOfflineCancelTooltip,
                  downloadedTooltip: l10n.sermonOfflineDeleteTooltip,
                  onPressed: onDownloadPressed!,
                ),
              ],
            ],
          ),
          const SizedBox(height: 14),
          Slider(
            value: progressValue,
            onChanged: canSeek ? onSeekToProgress : null,
          ),
          Row(
            children: [
              Text(formatDurationClock(hasAudio ? position : Duration.zero)),
              const Spacer(),
              Text(formatDurationClock(duration)),
            ],
          ),
          if (loadError != null) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: Text(
                    l10n.sermonAudioUnavailable,
                    style: textTheme.bodySmall?.copyWith(
                      color: colorScheme.error,
                    ),
                  ),
                ),
                TextButton.icon(
                  onPressed: onRetryLoad,
                  icon: const Icon(Icons.refresh),
                  label: Text(l10n.retryAction),
                ),
              ],
            ),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              IconButton.filledTonal(
                tooltip: l10n.rewindTooltip,
                onPressed: canSeek ? onRewind : null,
                icon: const Icon(Icons.replay_rounded),
              ),
              const SizedBox(width: 8),
              IconButton.filled(
                tooltip: l10n.playTooltip,
                iconSize: 32,
                onPressed: hasAudio && !isLoadingSource && loadError == null
                    ? onTogglePlayback
                    : null,
                icon: Icon(
                  isBuffering
                      ? Icons.hourglass_top
                      : isPlaying
                      ? Icons.pause
                      : Icons.play_arrow,
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filledTonal(
                tooltip: l10n.forwardTooltip,
                onPressed: canSeek ? onForward : null,
                icon: const Icon(Icons.forward_30),
              ),
              const Spacer(),
              OutlinedButton.icon(
                onPressed: hasAudio ? onSpeedPressed : null,
                icon: const Icon(Icons.speed),
                label: Text('${speed.toStringAsFixed(speed == 1 ? 0 : 2)}x'),
              ),
            ],
          ),
        ],
      ),
    );

    if (borderRadius != null) {
      return Material(
        color: colorScheme.tintedCardColor,
        borderRadius: borderRadius,
        clipBehavior: Clip.antiAlias,
        child: content,
      );
    }
    return Card(child: content);
  }

  double _progressValue({required bool hasAudio}) {
    if (!hasAudio) {
      return 0;
    }
    if (duration.inMilliseconds <= 0) {
      return 0;
    }
    return (position.inMilliseconds / duration.inMilliseconds)
        .clamp(0, 1)
        .toDouble();
  }

  String _audioStatusLabel(AppLocalizations l10n, {required bool hasAudio}) {
    if (!hasAudio) {
      return l10n.sermonAudioMissing;
    }
    if (loadError != null) {
      return l10n.sermonAudioUnavailable;
    }
    if (isLoadingSource) {
      return l10n.sermonAudioLoading;
    }
    if (downloadState.isDownloaded && loadedUrl != null) {
      return l10n.sermonAudioOfflineReady;
    }
    if (loadedUrl != null) {
      return l10n.sermonAudioReady;
    }
    return l10n.sermonAudioPreparing;
  }

  IconData _audioStatusIcon({required bool hasAudio}) {
    if (!hasAudio) {
      return Icons.volume_off_outlined;
    }
    if (loadError != null) {
      return Icons.error_outline;
    }
    if (isLoadingSource) {
      return Icons.downloading_outlined;
    }
    if (downloadState.isDownloaded && loadedUrl != null) {
      return Icons.offline_pin_rounded;
    }
    if (loadedUrl != null) {
      return Icons.check_circle_outline;
    }
    return Icons.schedule_outlined;
  }

  Color _audioStatusColor(ColorScheme colorScheme, {required bool hasAudio}) {
    if (!hasAudio) {
      return colorScheme.onSurfaceVariant;
    }
    if (loadError != null) {
      return colorScheme.error;
    }
    if (loadedUrl != null) {
      return colorScheme.primary;
    }
    return colorScheme.tertiary;
  }
}

class _SleepTimerButton extends StatelessWidget {
  const _SleepTimerButton({
    required this.state,
    required this.tooltip,
    required this.onPressed,
  });

  final SermonSleepTimerState state;
  final String tooltip;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;

    if (!state.isActive) {
      return IconButton(
        tooltip: tooltip,
        visualDensity: VisualDensity.compact,
        onPressed: onPressed,
        icon: const Icon(Icons.bedtime_outlined, size: 20),
      );
    }

    final label = state.mode == SermonSleepTimerMode.endOfSermon
        ? 'END'
        : formatDurationClock(state.remaining ?? Duration.zero);

    return Tooltip(
      message: tooltip,
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onPressed,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: colorScheme.primaryContainer,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.bedtime_rounded,
                  size: 15,
                  color: colorScheme.onPrimaryContainer,
                ),
                const SizedBox(width: 4),
                Text(
                  label,
                  style: textTheme.labelSmall?.copyWith(
                    color: colorScheme.onPrimaryContainer,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _DownloadAudioButton extends StatelessWidget {
  const _DownloadAudioButton({
    required this.state,
    required this.downloadTooltip,
    required this.cancelTooltip,
    required this.downloadedTooltip,
    required this.onPressed,
  });

  final SermonAudioDownloadState state;
  final String downloadTooltip;
  final String cancelTooltip;
  final String downloadedTooltip;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    if (state.isDownloading) {
      return IconButton(
        tooltip: cancelTooltip,
        visualDensity: VisualDensity.compact,
        onPressed: onPressed,
        icon: SizedBox(
          width: 20,
          height: 20,
          child: Stack(
            alignment: Alignment.center,
            children: [
              CircularProgressIndicator(
                value: state.progress > 0 ? state.progress : null,
                strokeWidth: 2.2,
              ),
              Icon(Icons.close, size: 11, color: colorScheme.primary),
            ],
          ),
        ),
      );
    }

    if (state.isDownloaded) {
      return IconButton(
        tooltip: downloadedTooltip,
        visualDensity: VisualDensity.compact,
        onPressed: onPressed,
        icon: Icon(
          Icons.download_done_rounded,
          size: 20,
          color: colorScheme.primary,
        ),
      );
    }

    return IconButton(
      tooltip: downloadTooltip,
      visualDensity: VisualDensity.compact,
      onPressed: onPressed,
      icon: const Icon(Icons.download_for_offline_outlined, size: 20),
    );
  }
}
