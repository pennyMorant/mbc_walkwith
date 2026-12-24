import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../domain/sermon.dart';
import 'sermon_audio_cache_models.dart';
import 'sermon_audio_cache_store.dart';
import 'sermon_audio_downloads.dart';
import 'sermon_audio_transfer.dart';

export 'sermon_audio_cache_models.dart';
export 'sermon_audio_cache_providers.dart';
export 'sermon_audio_transfer.dart' hide SermonAudioTransfer;

/// Offline copies of sermon audio under `<rootDirectory>/sermon_audio`.
///
/// The app creates one manager at startup and calls [ensureInitialized] right
/// away; every public async method also awaits it. An index that cannot be
/// loaded is reported once and the cache works as empty until the App starts
/// again: sermons stream, and downloads, removals and clearing fail with
/// that failure, so none saves an index without the downloads it could not
/// read.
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
       ) {
    _downloads = SermonAudioDownloads(
      store: _store,
      transfer: SermonAudioTransfer(dio: dio ?? Dio(), downloader: downloader),
      errorReporter: errorReporter,
      onChanged: _emitChange,
      onStatsChanged: _emitStats,
    );
  }

  final AppErrorReporter _errorReporter;
  final SermonAudioCacheStore _store;
  late final SermonAudioDownloads _downloads;
  final _changesController = StreamController<String>.broadcast();
  final _statsController = StreamController<SermonAudioCacheStats>.broadcast();

  Future<void>? _initFuture;
  ({Object error, StackTrace stackTrace})? _loadFailure;
  bool _disposed = false;

  /// Loads the cache index and removes partial downloads left by an
  /// interrupted session, once. It does not fail: a failed load leaves the
  /// cache empty (see the class comment).
  Future<void> ensureInitialized() => _initFuture ??= _initializeInternal();

  Future<void> _initializeInternal() async {
    try {
      await _store.load();
    } catch (error, stackTrace) {
      // Any failure: the store reported it and kept no entries.
      _loadFailure = (error: error, stackTrace: stackTrace);
    }
    _emitStats();
  }

  /// Waits for the index before a write; fails with its load failure.
  Future<void> _ensureIndexLoaded() async {
    await ensureInitialized();
    if (_loadFailure case (:final error, :final stackTrace)) {
      Error.throwWithStackTrace(error, stackTrace);
    }
  }

  SermonAudioCacheStats get currentStats => _store.stats;

  Stream<SermonAudioCacheStats> watchStats() async* {
    await ensureInitialized();
    yield currentStats;
    yield* _statsController.stream;
  }

  /// [sermonId]'s offline audio, or null when it streams. An entry whose
  /// file is gone is dropped, and so is one downloaded from another URL than
  /// [expectedUrl], with its file: the sermon's audio changed, and the old
  /// file would stay counted and on disk until Clear all. When the index
  /// cannot be saved then, that is reported and the sermon still streams.
  Future<File?> resolveLocalFile(String sermonId, {String? expectedUrl}) async {
    await ensureInitialized();
    if (_downloads.isCancelling(sermonId)) return null;
    final entry = _store.matchingEntry(sermonId);
    if (entry == null) return null;
    final file = _store.fileFor(entry.fileName);
    final outdated = !SermonAudioCacheStore.isFrom(entry, expectedUrl);
    if (!outdated && await file.exists() && await file.length() > 0) {
      return file;
    }
    try {
      await _store.inOrder(() async {
        // Unless a download installed the sermon again meanwhile.
        if (identical(_store.matchingEntry(sermonId), entry)) {
          _store.remove(sermonId);
          await _store.persist();
          // After the save: an index that cannot be saved keeps listing the
          // file, which the next start drops again.
          if (outdated) await _store.deleteIfExists(file);
        }
      });
    } catch (error, stack) {
      // The device storage failed (a full disk). The entry is already gone
      // from memory, so playback and downloads go ahead; the index on disk
      // drops it at its next load or save (a missing file), or at the next
      // play (an outdated one).
      _errorReporter.report(
        error,
        stack,
        context: outdated
            ? 'dropping outdated sermon audio'
            : 'dropping missing sermon audio',
      );
    }
    _emitChange(sermonId);
    _emitStats();
    return null;
  }

  SermonAudioDownloadState stateFor(String sermonId, {String? expectedUrl}) {
    final active = _downloads.stateFor(sermonId);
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
    await _ensureIndexLoaded();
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

    return _downloads.download(sermon.id, audioUrl);
  }

  /// Stops [sermonId]'s running download; it fails as cancelled
  /// (`isSermonAudioDownloadCancelled`).
  void cancelDownload(String sermonId) => _downloads.cancel(sermonId);

  Future<void> delete(String sermonId) async {
    await _ensureIndexLoaded();
    cancelDownload(sermonId);
    await _store.inOrder(() async {
      final entry = _store.remove(sermonId);
      if (entry != null) {
        await _store.deleteIfExists(_store.fileFor(entry.fileName));
        await _store.persist();
      }
    });
    _emitChange(sermonId);
    _emitStats();
  }

  /// Removes every offline file. A download that is still running or being
  /// installed ends cancelled and keeps nothing.
  Future<void> clearAll() async {
    await _ensureIndexLoaded();
    _downloads.cancelAll();
    await _store.inOrder(() async {
      await _store.deleteAllFiles();
      _store.clear();
      await _store.persist();
    });
    _emitChange('*');
    _emitStats();
  }

  void dispose() {
    _disposed = true;
    _downloads.dispose();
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
