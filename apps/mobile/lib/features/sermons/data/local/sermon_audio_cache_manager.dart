import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../domain/sermon.dart';
import 'sermon_audio_cache_models.dart';
import 'sermon_audio_cache_store.dart';
import 'sermon_audio_transfer.dart';

export 'sermon_audio_cache_models.dart';
export 'sermon_audio_cache_providers.dart';
export 'sermon_audio_transfer.dart' show SermonAudioDownloader;

/// Offline copies of sermon audio under `<rootDirectory>/sermon_audio`.
///
/// The app creates one manager at startup and calls [ensureInitialized] right
/// away; every public async method also awaits it, so a failed start is
/// reported and retried on first use.
class SermonAudioCacheManager {
  SermonAudioCacheManager({
    required Directory rootDirectory,
    required AppErrorReporter errorReporter,
    Dio? dio,
    SermonAudioDownloader? downloader,
  }) : _errorReporter = errorReporter,
       _store = SermonAudioCacheStore(
         rootDirectory: rootDirectory,
         errorReporter: errorReporter,
       ),
       _transfer = SermonAudioTransfer(
         dio: dio ?? Dio(),
         downloader: downloader,
       );

  final AppErrorReporter _errorReporter;
  final SermonAudioCacheStore _store;
  final SermonAudioTransfer _transfer;

  final _activeStates = <String, SermonAudioDownloadState>{};
  final _cancelTokens = <String, CancelToken>{};
  final _inFlightDownloads = <String, Future<File>>{};
  final _changesController = StreamController<String>.broadcast();
  final _statsController = StreamController<SermonAudioCacheStats>.broadcast();

  bool _initialized = false;
  Future<void>? _initFuture;
  bool _disposed = false;

  /// Loads the cache index and removes partial downloads left by an
  /// interrupted session.
  Future<void> ensureInitialized() {
    if (_initialized) return Future.value();
    return _initFuture ??= _initializeInternal().catchError((
      Object error,
      StackTrace stackTrace,
    ) {
      _initFuture = null;
      Error.throwWithStackTrace(error, stackTrace);
    });
  }

  Future<void> _initializeInternal() async {
    await _store.load();
    _initialized = true;
    _emitStats();
  }

  SermonAudioCacheStats get currentStats => _store.stats;

  Stream<SermonAudioCacheStats> watchStats() async* {
    await ensureInitialized();
    yield currentStats;
    yield* _statsController.stream;
  }

  Future<File?> resolveLocalFile(String sermonId, {String? expectedUrl}) async {
    await ensureInitialized();
    final entry = _store.matchingEntry(sermonId, expectedUrl: expectedUrl);
    if (entry == null) return null;
    final file = _store.fileFor(entry.fileName);
    if (await file.exists() && await file.length() > 0) {
      return file;
    }
    _store.remove(sermonId);
    await _store.persist();
    _emitChange(sermonId);
    _emitStats();
    return null;
  }

  SermonAudioDownloadState stateFor(String sermonId, {String? expectedUrl}) {
    final active = _activeStates[sermonId];
    if (active != null) {
      return active;
    }
    final entry = _store.matchingEntry(sermonId, expectedUrl: expectedUrl);
    if (entry == null) {
      return const SermonAudioDownloadState.notDownloaded();
    }
    return SermonAudioDownloadState.downloaded(
      filePath: _store.fileFor(entry.fileName).path,
      sizeBytes: entry.sizeBytes,
    );
  }

  Stream<SermonAudioDownloadState> watchState(
    String sermonId, {
    String? expectedUrl,
  }) async* {
    await ensureInitialized();
    yield stateFor(sermonId, expectedUrl: expectedUrl);
    await for (final changedId in _changesController.stream) {
      if (changedId == sermonId || changedId == '*') {
        yield stateFor(sermonId, expectedUrl: expectedUrl);
      }
    }
  }

  Future<File> download(Sermon sermon) async {
    await ensureInitialized();
    final audioUrl = sermon.audioUrl?.trim();
    if (audioUrl == null || audioUrl.isEmpty) {
      throw StateError('Sermon ${sermon.id} does not have an audio URL.');
    }

    final existingFile = await resolveLocalFile(
      sermon.id,
      expectedUrl: audioUrl,
    );
    if (existingFile != null) {
      return existingFile;
    }

    final inFlight = _inFlightDownloads[sermon.id];
    if (inFlight != null) {
      return inFlight;
    }

    final future = _downloadInternal(sermon.id, audioUrl);
    _inFlightDownloads[sermon.id] = future;
    try {
      return await future;
    } finally {
      _inFlightDownloads.remove(sermon.id);
    }
  }

  Future<File> _downloadInternal(String sermonId, String audioUrl) async {
    await _store.ensureDirectory();

    final fileName = _store.fileNameFor(sermonId, audioUrl);
    final targetFile = _store.fileFor(fileName);
    final partFile = File('${targetFile.path}.part');
    final cancelToken = CancelToken();
    _cancelTokens[sermonId] = cancelToken;
    _activeStates[sermonId] = const SermonAudioDownloadState.downloading(0);
    _emitChange(sermonId);

    try {
      var lastProgress = -1.0;
      void handleProgress(int received, int total) {
        final progress = total > 0 ? (received / total).clamp(0.0, 0.99) : 0.0;
        if ((progress - lastProgress).abs() >= 0.02 || lastProgress < 0) {
          lastProgress = progress;
          _activeStates[sermonId] = SermonAudioDownloadState.downloading(
            progress,
          );
          _emitChange(sermonId);
        }
      }

      await _transfer.fetch(
        audioUrl,
        partFile.path,
        cancelToken: cancelToken,
        onReceiveProgress: handleProgress,
      );

      if (cancelToken.isCancelled) {
        await _store.deleteIfExists(partFile);
        _activeStates.remove(sermonId);
        _emitChange(sermonId);
        throw DioException.requestCancelled(
          requestOptions: RequestOptions(path: audioUrl),
          reason: 'Download cancelled',
        );
      }

      final length = await partFile.length();
      if (length <= 0) {
        await _store.deleteIfExists(partFile);
        throw const FileSystemException('Downloaded audio file is empty.');
      }

      await _store.installFile(
        sermonId,
        fileName: fileName,
        partFile: partFile,
      );

      _store.put(
        SermonAudioCacheEntry(
          sermonId: sermonId,
          audioUrl: audioUrl,
          fileName: fileName,
          sizeBytes: length,
          downloadedAt: DateTime.now().toUtc(),
        ),
      );
      _activeStates.remove(sermonId);
      await _store.persist();
      _emitChange(sermonId);
      _emitStats();
      return targetFile;
    } on DioException catch (error) {
      await _store.deleteIfExists(partFile);
      if (CancelToken.isCancel(error) || cancelToken.isCancelled) {
        _activeStates.remove(sermonId);
      } else {
        _activeStates[sermonId] = SermonAudioDownloadState.failed(
          error.message ?? 'Download failed',
        );
      }
      _emitChange(sermonId);
      rethrow;
    } catch (error, stack) {
      // Not the network: the device storage or the App failed.
      _errorReporter.report(error, stack, context: 'downloading sermon audio');
      await _store.deleteIfExists(partFile);
      _activeStates[sermonId] = SermonAudioDownloadState.failed(
        error.toString(),
      );
      _emitChange(sermonId);
      rethrow;
    } finally {
      _cancelTokens.remove(sermonId);
    }
  }

  void cancelDownload(String sermonId) {
    final token = _cancelTokens.remove(sermonId);
    if (token != null && !token.isCancelled) {
      token.cancel('Cancelled by user');
    }
    _activeStates.remove(sermonId);
    _emitChange(sermonId);
  }

  Future<void> delete(String sermonId) async {
    await ensureInitialized();
    cancelDownload(sermonId);
    final entry = _store.remove(sermonId);
    if (entry != null) {
      await _store.deleteIfExists(_store.fileFor(entry.fileName));
      await _store.persist();
    }
    _activeStates.remove(sermonId);
    _emitChange(sermonId);
    _emitStats();
  }

  Future<void> clearAll() async {
    await ensureInitialized();
    for (final sermonId in _cancelTokens.keys.toList(growable: false)) {
      cancelDownload(sermonId);
    }
    await _store.deleteAllFiles();
    _store.clear();
    _activeStates.clear();
    await _store.persist();
    _emitChange('*');
    _emitStats();
  }

  void dispose() {
    _disposed = true;
    for (final token in _cancelTokens.values) {
      if (!token.isCancelled) {
        token.cancel('Disposed');
      }
    }
    _cancelTokens.clear();
    unawaited(_changesController.close());
    unawaited(_statsController.close());
  }

  void _emitChange(String sermonId) {
    if (!_disposed && !_changesController.isClosed) {
      _changesController.add(sermonId);
    }
  }

  void _emitStats() {
    if (!_disposed && !_statsController.isClosed) {
      _statsController.add(currentStats);
    }
  }
}
