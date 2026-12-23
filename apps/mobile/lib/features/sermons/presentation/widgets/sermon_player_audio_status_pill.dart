import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../data/local/sermon_audio_cache_manager.dart';
import 'sermon_audio_status_pill.dart';

/// The player's audio status: missing, unavailable, loading, offline ready,
/// ready, or preparing.
class SermonPlayerAudioStatusPill extends StatelessWidget {
  const SermonPlayerAudioStatusPill({
    super.key,
    required this.hasAudio,
    required this.loadedUrl,
    required this.loadError,
    required this.isLoadingSource,
    required this.downloadState,
  });

  final bool hasAudio;
  final String? loadedUrl;
  final String? loadError;
  final bool isLoadingSource;
  final SermonAudioDownloadState downloadState;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    return SermonAudioStatusPill(
      label: _audioStatusLabel(l10n, hasAudio: hasAudio),
      icon: _audioStatusIcon(hasAudio: hasAudio),
      color: _audioStatusColor(colorScheme, hasAudio: hasAudio),
    );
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
