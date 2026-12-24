import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../theme/app_colors.dart';
import '../../application/player/sermon_sleep_timer.dart';
import '../../domain/sermon.dart';
import '../../domain/sermon_offline_audio.dart';
import 'sermon_download_audio_button.dart';
import 'sermon_player_audio_status_pill.dart';
import 'sermon_sleep_timer_button.dart';

/// The detail page's player. A sermon without audio gets one compact row
/// that says so and points to the notes and scripture below; every other
/// state (preparing, loading, ready, offline, load error with retry) keeps
/// the full player.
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
    if (!sermon.hasAudio) {
      return _surface(context, const _AudioMissingRow());
    }
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final textTheme = Theme.of(context).textTheme;
    final canSeek = loadedUrl != null && loadError == null;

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
                    loadedUrl: loadedUrl,
                    loadError: loadError,
                    isLoadingSource: isLoadingSource,
                    downloadState: downloadState,
                  ),
                ),
              ),
              if (onSleepTimerPressed != null) ...[
                const SizedBox(width: 4),
                SermonSleepTimerButton(
                  state: sleepTimerState,
                  tooltip: l10n.sermonSleepTimerTitle,
                  onPressed: onSleepTimerPressed!,
                ),
              ],
              if (onDownloadPressed != null) ...[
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
            value: _progressValue(),
            onChanged: canSeek ? onSeekToProgress : null,
          ),
          Row(
            children: [
              Text(formatDurationClock(position)),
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
                onPressed: !isLoadingSource && loadError == null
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
                onPressed: onSpeedPressed,
                icon: const Icon(Icons.speed),
                label: Text('${speed.toStringAsFixed(speed == 1 ? 0 : 2)}x'),
              ),
            ],
          ),
        ],
      ),
    );

    return _surface(context, content);
  }

  Widget _surface(BuildContext context, Widget content) {
    if (borderRadius != null) {
      return Material(
        color: Theme.of(context).colorScheme.tintedCardColor,
        borderRadius: borderRadius,
        clipBehavior: Clip.antiAlias,
        child: content,
      );
    }
    return Card(child: content);
  }

  double _progressValue() {
    if (duration.inMilliseconds <= 0) {
      return 0;
    }
    return (position.inMilliseconds / duration.inMilliseconds)
        .clamp(0, 1)
        .toDouble();
  }
}

class _AudioMissingRow extends StatelessWidget {
  const _AudioMissingRow();

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
      child: Row(
        children: [
          Icon(
            Icons.volume_off_outlined,
            size: 20,
            color: colorScheme.onSurfaceVariant,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              AppLocalizations.of(context)!.sermonAudioMissingDetail,
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: colorScheme.onSurfaceVariant),
            ),
          ),
        ],
      ),
    );
  }
}
