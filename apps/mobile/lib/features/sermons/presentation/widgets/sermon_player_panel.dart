import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../application/player/sermon_player_session.dart';
import '../../application/player/sermon_player_session_provider.dart';
import '../../application/player/sermon_sleep_timer.dart';
import '../../data/local/sermon_audio_cache_manager.dart';
import '../../domain/sermon.dart';
import 'sermon_player_view.dart';
import 'sermon_sleep_timer_sheet.dart';

class SermonPlayerPanel extends ConsumerStatefulWidget {
  const SermonPlayerPanel({
    super.key,
    required this.sermon,
    required this.onSpeedPressed,
    this.speed,
    this.borderRadius,
  });

  final Sermon sermon;
  final double? speed;
  final VoidCallback onSpeedPressed;
  final BorderRadius? borderRadius;

  @override
  ConsumerState<SermonPlayerPanel> createState() => _SermonPlayerPanelState();
}

class _SermonPlayerPanelState extends ConsumerState<SermonPlayerPanel> {
  late final SermonPlayerSession _session;

  @override
  void initState() {
    super.initState();
    _session = ref.read(sermonPlayerSessionProvider)
      ..addListener(_handleSessionChanged);
    _syncSession();
  }

  @override
  void didUpdateWidget(covariant SermonPlayerPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.sermon.audioUrl != widget.sermon.audioUrl ||
        oldWidget.sermon.id != widget.sermon.id ||
        oldWidget.speed != widget.speed) {
      _syncSession();
    }
  }

  @override
  void dispose() {
    _session.removeListener(_handleSessionChanged);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final downloadState =
        ref
            .watch(
              sermonAudioDownloadProvider((
                sermonId: widget.sermon.id,
                audioUrl: widget.sermon.audioUrl,
              )),
            )
            .value ??
        const SermonAudioDownloadState.notDownloaded();

    return ValueListenableBuilder<Duration>(
      valueListenable: _session.positionNotifier,
      builder: (context, position, _) {
        return ValueListenableBuilder<SermonSleepTimerState>(
          valueListenable: _session.sleepTimerNotifier,
          builder: (context, sleepTimerState, _) {
            return SermonPlayerView(
              sermon: widget.sermon,
              speed: widget.speed ?? _session.speed,
              position: position,
              duration: _session.effectiveDuration(widget.sermon),
              loadedUrl: _session.loadedUrl,
              loadError: _session.loadError,
              isPlaying: _session.isPlaying,
              isBuffering: _session.isBuffering,
              isLoadingSource: _session.isLoadingSource,
              downloadState: downloadState,
              sleepTimerState: sleepTimerState,
              onSeekToProgress: _session.seekToProgress,
              onRetryLoad: _retryLoad,
              onRewind: () =>
                  _session.seekRelative(const Duration(seconds: -15)),
              onForward: () =>
                  _session.seekRelative(const Duration(seconds: 30)),
              onTogglePlayback: _session.togglePlayback,
              onSpeedPressed: widget.onSpeedPressed,
              onDownloadPressed: () => _handleDownloadPressed(downloadState),
              onSleepTimerPressed: () =>
                  showSermonSleepTimerSheet(context, _session),
              borderRadius: widget.borderRadius,
            );
          },
        );
      },
    );
  }

  /// A load also fails when the account's saved position cannot be read
  /// because the session restore failed. Retrying restores it again and
  /// waits for the answer: the account key keeps the old error until then.
  Future<void> _retryLoad() async {
    await restoreSessionForRefresh(ref);
    _syncSession(reloadSource: true);
  }

  void _syncSession({bool reloadSource = false}) {
    Future.microtask(() {
      if (!mounted) {
        return null;
      }
      return _session.update(
        sermon: widget.sermon,
        speed: widget.speed,
        reloadSource: reloadSource,
      );
    });
  }

  Future<void> _handleDownloadPressed(
    SermonAudioDownloadState downloadState,
  ) async {
    final l10n = AppLocalizations.of(context)!;
    final cacheManager = ref.read(sermonAudioCacheManagerProvider);

    if (downloadState.isDownloading) {
      cacheManager.cancelDownload(widget.sermon.id);
      return;
    }

    if (downloadState.isDownloaded) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(l10n.sermonOfflineDeleteTitle),
          content: Text(l10n.sermonOfflineDeleteConfirm),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: Text(l10n.cancelAction),
            ),
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: Text(l10n.deleteAction),
            ),
          ],
        ),
      );
      if (confirmed == true) {
        await _deleteDownload(cacheManager, l10n);
      }
      return;
    }

    try {
      await cacheManager.download(widget.sermon);
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.sermonOfflineDownloadedMessage)),
      );
      if (_session.loadError != null) {
        unawaited(_retryLoad());
      }
    } catch (error) {
      // A download the member cancelled already shows as not downloaded.
      // The cache manager reported a failure that was not the network; here
      // the member is told the download did not finish.
      if (!mounted || isSermonAudioDownloadCancelled(error)) {
        return;
      }
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l10n.sermonOfflineDownloadFailed)));
    }
  }

  /// Removing the file and the index entry only touches device storage, so
  /// a failure is reported; the cache already reported a failed index load.
  Future<void> _deleteDownload(
    SermonAudioCacheManager cacheManager,
    AppLocalizations l10n,
  ) async {
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await cacheManager.delete(widget.sermon.id);
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'removing offline sermon audio',
      );
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l10n.sermonOfflineDeleteFailed)));
    }
  }

  void _handleSessionChanged() {
    if (mounted) {
      setState(() {});
    }
  }
}
