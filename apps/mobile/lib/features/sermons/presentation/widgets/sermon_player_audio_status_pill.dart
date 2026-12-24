import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../domain/sermon_offline_audio.dart';
import 'sermon_audio_status_pill.dart';

/// The player's audio status: unavailable, loading, offline ready, ready,
/// or preparing. A sermon without audio shows no player, so no pill.
class SermonPlayerAudioStatusPill extends StatelessWidget {
  const SermonPlayerAudioStatusPill({
    super.key,
    required this.loadedUrl,
    required this.loadError,
    required this.isLoadingSource,
    required this.downloadState,
  });

  final String? loadedUrl;
  final String? loadError;
  final bool isLoadingSource;
  final SermonAudioDownloadState downloadState;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    return SermonAudioStatusPill(
      label: _audioStatusLabel(l10n),
      icon: _audioStatusIcon(),
      color: _audioStatusColor(colorScheme),
    );
  }

  String _audioStatusLabel(AppLocalizations l10n) {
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

  IconData _audioStatusIcon() {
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

  Color _audioStatusColor(ColorScheme colorScheme) {
    if (loadError != null) {
      return colorScheme.error;
    }
    if (loadedUrl != null) {
      return colorScheme.primary;
    }
    return colorScheme.tertiary;
  }
}
