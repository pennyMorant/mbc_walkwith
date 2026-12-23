import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../theme/app_colors.dart';
import '../../application/player/sermon_sleep_timer.dart';
import '../../data/local/sermon_audio_cache_manager.dart';
import '../../domain/sermon.dart';
import 'sermon_download_audio_button.dart';
import 'sermon_player_audio_status_pill.dart';
import 'sermon_sleep_timer_button.dart';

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
                  child: SermonPlayerAudioStatusPill(
                    hasAudio: hasAudio,
                    loadedUrl: loadedUrl,
                    loadError: loadError,
                    isLoadingSource: isLoadingSource,
                    downloadState: downloadState,
                  ),
                ),
              ),
              if (hasAudio && onSleepTimerPressed != null) ...[
                const SizedBox(width: 4),
                SermonSleepTimerButton(
                  state: sleepTimerState,
                  tooltip: l10n.sermonSleepTimerTitle,
                  onPressed: onSleepTimerPressed!,
                ),
              ],
              if (hasAudio && onDownloadPressed != null) ...[
                const SizedBox(width: 2),
                SermonDownloadAudioButton(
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
}
