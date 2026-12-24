import 'dart:io';

import 'package:dio/dio.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import 'sermon_audio_cache_models.dart';
import 'sermon_audio_cache_store.dart';
import 'sermon_audio_transfer.dart';

/// The sermon audio downloads that are running or failed in this App
/// session: their progress, how to cancel them, and the one request per
/// sermon a second download joins. A finished download is installed in the
/// [SermonAudioCacheStore]; `SermonAudioCacheManager` owns everything else.
class SermonAudioDownloads {
  SermonAudioDownloads({
    required SermonAudioCacheStore store,
    required SermonAudioTransfer transfer,
    required AppErrorReporter errorReporter,
    required void Function(String sermonId) onChanged,
    required void Function() onStatsChanged,
  }) : _store = store,
       _transfer = transfer,
       _errorReporter = errorReporter,
       _onChanged = onChanged,
       _onStatsChanged = onStatsChanged;

  final SermonAudioCacheStore _store;
  final SermonAudioTransfer _transfer;
  final AppErrorReporter _errorReporter;
  final void Function(String sermonId) _onChanged;
  final void Function() _onStatsChanged;

  final _states = <String, SermonAudioDownloadState>{};
  final _cancelTokens = <String, CancelToken>{};
  final _inFlight = <String, Future<File>>{};

  /// How often each sermon's download was cancelled, so a call waiting for a
  /// cancelled download to end knows whether it was cancelled too.
  final _cancels = <String, int>{};

  /// The state of [sermonId]'s download while it runs, is being cancelled
  /// or after it failed; null when there is none.
  SermonAudioDownloadState? stateFor(String sermonId) => _states[sermonId];

  /// Whether [sermonId]'s download was cancelled and has not ended yet. Its
  /// install may have added it to the index already; it is removed again
  /// before the download ends, so it is not offered meanwhile.
  bool isCancelling(String sermonId) {
    final token = _cancelTokens[sermonId];
    return token != null && token.isCancelled;
  }

  /// Downloads [audioUrl] into the cache. A call while [sermonId]'s download
  /// runs joins it. A call while a cancelled one ends (its install may be
  /// undone) shows as downloading and starts again once it has, unless it
  /// is cancelled meanwhile too.
  Future<File> download(String sermonId, String audioUrl) async {
    Future<File>? ended;
    while (true) {
      final inFlight = _inFlight[sermonId];
      if (inFlight == null || identical(inFlight, ended)) {
        break;
      }
      if (!isCancelling(sermonId)) {
        return inFlight;
      }
      ended = inFlight;
      final cancels = _cancels[sermonId] ?? 0;
      _states[sermonId] = const SermonAudioDownloadState.downloading(0);
      _onChanged(sermonId);
      try {
        await inFlight;
      } catch (_) {
        // The cancelled download's own caller has its failure.
      }
      if ((_cancels[sermonId] ?? 0) != cancels) {
        throw _cancelled(audioUrl);
      }
    }
    final future = _download(sermonId, audioUrl);
    _inFlight[sermonId] = future;
    try {
      return await future;
    } finally {
      if (identical(_inFlight[sermonId], future)) {
        _inFlight.remove(sermonId);
      }
    }
  }

  /// Stops [sermonId]'s download; it fails with Dio's cancelled-request
  /// error (`isSermonAudioDownloadCancelled`). It shows as not downloaded at
  /// once, also while its install, if it had begun, is being undone; the
  /// download forgets it when it ends. A failed download is forgotten.
  void cancel(String sermonId) {
    _cancels[sermonId] = (_cancels[sermonId] ?? 0) + 1;
    final token = _cancelTokens[sermonId];
    if (token == null) {
      _states.remove(sermonId);
    } else {
      if (!token.isCancelled) {
        token.cancel('Cancelled by user');
      }
      _states[sermonId] = const SermonAudioDownloadState.notDownloaded();
    }
    _onChanged(sermonId);
  }

  /// Forgets [sermonId]'s failed download, once its audio is found on the
  /// device after all.
  void forgetFailure(String sermonId) {
    if (_states[sermonId]?.status == SermonAudioDownloadStatus.failed) {
      _states.remove(sermonId);
      _onChanged(sermonId);
    }
  }

  /// Cancels every running download and forgets the failed ones.
  void cancelAll() {
    for (final sermonId in _cancelTokens.keys.toList(growable: false)) {
      cancel(sermonId);
    }
    _states.removeWhere((sermonId, _) => !_cancelTokens.containsKey(sermonId));
  }

  void dispose() {
    for (final token in _cancelTokens.values) {
      if (!token.isCancelled) {
        token.cancel('Disposed');
      }
    }
    _cancelTokens.clear();
  }

  Future<File> _download(String sermonId, String audioUrl) async {
    final fileName = _store.fileNameFor(sermonId, audioUrl);
    final targetFile = _store.fileFor(fileName);
    final partFile = File('${targetFile.path}.part');
    final cancelToken = CancelToken();
    _cancelTokens[sermonId] = cancelToken;
    _states[sermonId] = const SermonAudioDownloadState.downloading(0);
    _onChanged(sermonId);

    try {
      await _store.ensureDirectory();
      var lastProgress = -1.0;
      void handleProgress(int received, int total) {
        if (cancelToken.isCancelled) {
          return;
        }
        final progress = total > 0 ? (received / total).clamp(0.0, 0.99) : 0.0;
        if ((progress - lastProgress).abs() >= 0.02 || lastProgress < 0) {
          lastProgress = progress;
          _states[sermonId] = SermonAudioDownloadState.downloading(progress);
          _onChanged(sermonId);
        }
      }

      await _transfer.fetch(
        audioUrl,
        partFile.path,
        cancelToken: cancelToken,
        onReceiveProgress: handleProgress,
      );

      await _store.inOrder(
        () => _install(
          sermonId,
          audioUrl,
          fileName: fileName,
          partFile: partFile,
          cancelToken: cancelToken,
        ),
      );
      _states.remove(sermonId);
      _onChanged(sermonId);
      _onStatsChanged();
      return targetFile;
    } on DioException catch (error) {
      await _store.deleteIfExists(partFile);
      final cause = error.error;
      if (cause is FileSystemException) {
        // Dio wraps a write to the device that failed, such as a full disk:
        // storage, not the network.
        _errorReporter.report(
          cause,
          error.stackTrace,
          context: 'downloading sermon audio',
        );
      }
      if (CancelToken.isCancel(error)) {
        _states.remove(sermonId);
        _onChanged(sermonId);
        rethrow;
      }
      if (cancelToken.isCancelled) _endCancelled(sermonId, audioUrl);
      _states[sermonId] = SermonAudioDownloadState.failed(
        error.message ?? 'Download failed',
      );
      _onChanged(sermonId);
      rethrow;
    } catch (error, stack) {
      // Not the network: the device storage or the App failed. Reported as
      // unexpected, so the actions, which report every download failure that
      // reaches them, do not report the rethrown error again; one that ends
      // cancelled reaches them as a cancel.
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'downloading sermon audio',
      );
      await _store.deleteIfExists(partFile);
      if (cancelToken.isCancelled) _endCancelled(sermonId, audioUrl);
      _states[sermonId] = SermonAudioDownloadState.failed(error.toString());
      _onChanged(sermonId);
      rethrow;
    } finally {
      _cancelTokens.remove(sermonId);
    }
  }

  /// A download the member cancelled ends cancelled, as they asked, even
  /// when something else failed meanwhile (reported by the caller);
  /// [_install] kept nothing.
  Never _endCancelled(String sermonId, String audioUrl) {
    _states.remove(sermonId);
    _onChanged(sermonId);
    throw _cancelled(audioUrl);
  }

  /// Moves the fetched [partFile] into the cache and saves the index; run in
  /// [SermonAudioCacheStore.inOrder]. A download cancelled before its install
  /// ends, by the member or by clearing every download, is not kept: it ends
  /// cancelled, even when the cancel came while its file was being moved in.
  /// Nor is one whose index save fails (a full disk): its file would play
  /// this session and lie on disk unlisted after a restart.
  Future<void> _install(
    String sermonId,
    String audioUrl, {
    required String fileName,
    required File partFile,
    required CancelToken cancelToken,
  }) async {
    if (cancelToken.isCancelled) {
      await _store.deleteIfExists(partFile);
      throw _cancelled(audioUrl);
    }

    final length = await partFile.length();
    if (length <= 0) {
      await _store.deleteIfExists(partFile);
      throw const FileSystemException('Downloaded audio file is empty.');
    }

    await _store.installFile(sermonId, fileName: fileName, partFile: partFile);
    try {
      _store.put(
        SermonAudioCacheEntry(
          sermonId: sermonId,
          audioUrl: audioUrl,
          fileName: fileName,
          sizeBytes: length,
          downloadedAt: DateTime.now().toUtc(),
        ),
      );
      await _store.persist();
    } catch (_) {
      // Whatever failed the save, the index on disk does not list the file;
      // the download reports the failure.
      await _uninstall(sermonId, fileName);
      rethrow;
    }

    if (cancelToken.isCancelled) {
      await _uninstall(sermonId, fileName);
      await _store.persist();
      throw _cancelled(audioUrl);
    }
  }

  Future<void> _uninstall(String sermonId, String fileName) async {
    _store.remove(sermonId);
    await _store.deleteIfExists(_store.fileFor(fileName));
  }

  static DioException _cancelled(String audioUrl) {
    return DioException.requestCancelled(
      requestOptions: RequestOptions(path: audioUrl),
      reason: 'Download cancelled',
    );
  }
}
