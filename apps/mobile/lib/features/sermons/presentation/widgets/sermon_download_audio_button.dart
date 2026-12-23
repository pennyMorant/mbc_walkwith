import 'package:flutter/material.dart';

import '../../data/local/sermon_audio_cache_manager.dart';

/// Downloads sermon audio for offline use, cancels a running download, or
/// deletes the offline copy, depending on [state].
class SermonDownloadAudioButton extends StatelessWidget {
  const SermonDownloadAudioButton({
    super.key,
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
