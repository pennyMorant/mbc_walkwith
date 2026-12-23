import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../application/player/sermon_player_session.dart';
import '../../application/player/sermon_player_session_provider.dart';
import '../../application/player/sermon_sleep_timer.dart';
import '../../data/local/sermon_audio_cache_manager.dart';
import '../../domain/sermon.dart';
import 'sermon_player_view.dart';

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
              onRetryLoad: () => _syncSession(reloadSource: true),
              onRewind: () =>
                  _session.seekRelative(const Duration(seconds: -15)),
              onForward: () =>
                  _session.seekRelative(const Duration(seconds: 30)),
              onTogglePlayback: _session.togglePlayback,
              onSpeedPressed: widget.onSpeedPressed,
              onDownloadPressed: () => _handleDownloadPressed(downloadState),
              onSleepTimerPressed: _showSleepTimerSheet,
              borderRadius: widget.borderRadius,
            );
          },
        );
      },
    );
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
        await cacheManager.delete(widget.sermon.id);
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
        _syncSession(reloadSource: true);
      }
    } catch (_) {
      // The cache manager already reported a failure that was not the
      // network; here the member is told the download did not finish.
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.sermonOfflineDownloadFailed)),
      );
    }
  }

  Future<void> _showSleepTimerSheet() async {
    final l10n = AppLocalizations.of(context)!;
    final current = _session.sleepTimerState;
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (sheetContext) {
        return SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
                child: Text(
                  l10n.sermonSleepTimerTitle,
                  style: Theme.of(sheetContext).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              ListTile(
                leading: const Icon(Icons.timer_off_outlined),
                title: Text(l10n.sermonSleepTimerOff),
                trailing: !current.isActive ? const Icon(Icons.check) : null,
                onTap: () {
                  _session.cancelSleepTimer();
                  Navigator.of(sheetContext).pop();
                },
              ),
              for (final minutes in SermonSleepTimerState.presetMinutesList)
                ListTile(
                  leading: const Icon(Icons.bedtime_outlined),
                  title: Text(l10n.sermonSleepTimerMinutes(minutes)),
                  trailing:
                      current.mode == SermonSleepTimerMode.countdown &&
                          current.presetMinutes == minutes
                      ? const Icon(Icons.check)
                      : null,
                  onTap: () {
                    _session.setSleepTimer(
                      Duration(minutes: minutes),
                      presetMinutes: minutes,
                    );
                    Navigator.of(sheetContext).pop();
                  },
                ),
              ListTile(
                leading: const Icon(Icons.flag_outlined),
                title: Text(l10n.sermonSleepTimerEndOfSermon),
                trailing: current.mode == SermonSleepTimerMode.endOfSermon
                    ? const Icon(Icons.check)
                    : null,
                onTap: () {
                  _session.setSleepTimerEndOfSermon();
                  Navigator.of(sheetContext).pop();
                },
              ),
              const SizedBox(height: 8),
            ],
          ),
        );
      },
    );
  }

  void _handleSessionChanged() {
    if (mounted) {
      setState(() {});
    }
  }
}
