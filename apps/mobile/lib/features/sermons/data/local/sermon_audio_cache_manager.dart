import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../../domain/sermon.dart';

enum SermonAudioDownloadStatus {
  notDownloaded,
  downloading,
  downloaded,
  failed,
}

class SermonAudioDownloadState {
  const SermonAudioDownloadState({
    required this.status,
    this.progress = 0,
    this.sizeBytes = 0,
    this.filePath,
    this.errorMessage,
  });

  const SermonAudioDownloadState.notDownloaded()
    : this(status: SermonAudioDownloadStatus.notDownloaded);

  const SermonAudioDownloadState.downloading(double progress)
    : this(status: SermonAudioDownloadStatus.downloading, progress: progress);

  const SermonAudioDownloadState.downloaded({
    required String filePath,
    required int sizeBytes,
  }) : this(
         status: SermonAudioDownloadStatus.downloaded,
         progress: 1,
         sizeBytes: sizeBytes,
         filePath: filePath,
       );

  const SermonAudioDownloadState.failed(String message)
    : this(status: SermonAudioDownloadStatus.failed, errorMessage: message);

  final SermonAudioDownloadStatus status;
  final double progress;
  final int sizeBytes;
  final String? filePath;
  final String? errorMessage;

  bool get isDownloaded => status == SermonAudioDownloadStatus.downloaded;
  bool get isDownloading => status == SermonAudioDownloadStatus.downloading;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonAudioDownloadState &&
            other.status == status &&
            other.progress == progress &&
            other.sizeBytes == sizeBytes &&
            other.filePath == filePath &&
            other.errorMessage == errorMessage;
  }

  @override
  int get hashCode =>
      Object.hash(status, progress, sizeBytes, filePath, errorMessage);
}

class SermonAudioCacheEntry {
  const SermonAudioCacheEntry({
    required this.sermonId,
    required this.audioUrl,
    required this.fileName,
    required this.sizeBytes,
    required this.downloadedAt,
  });

  factory SermonAudioCacheEntry.fromJson(Map<String, Object?> json) {
    return SermonAudioCacheEntry(
      sermonId: (json['sermonId'] ?? '').toString(),
      audioUrl: (json['audioUrl'] ?? '').toString(),
      fileName: (json['fileName'] ?? '').toString(),
      sizeBytes: (json['sizeBytes'] as num?)?.toInt() ?? 0,
      downloadedAt:
          DateTime.tryParse((json['downloadedAt'] ?? '').toString()) ??
          DateTime.fromMillisecondsSinceEpoch(0, isUtc: true),
    );
  }

  final String sermonId;
  final String audioUrl;
  final String fileName;
  final int sizeBytes;
  final DateTime downloadedAt;

  Map<String, Object?> toJson() => {
    'sermonId': sermonId,
    'audioUrl': audioUrl,
    'fileName': fileName,
    'sizeBytes': sizeBytes,
    'downloadedAt': downloadedAt.toUtc().toIso8601String(),
  };
}

class SermonAudioCacheStats {
  const SermonAudioCacheStats({required this.count, required this.totalBytes});

  static const empty = SermonAudioCacheStats(count: 0, totalBytes: 0);

  final int count;
  final int totalBytes;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonAudioCacheStats &&
            other.count == count &&
            other.totalBytes == totalBytes;
  }

  @override
  int get hashCode => Object.hash(count, totalBytes);
}

typedef SermonAudioDownloader = Future<void> Function(
  String url,
  String savePath, {
  required CancelToken cancelToken,
  required void Function(int received, int total) onReceiveProgress,
});

class SermonAudioCacheManager {
  SermonAudioCacheManager({
    Dio? dio,
    SermonAudioDownloader? downloader,
    Future<Directory> Function()? rootDirectoryProvider,
  }) : _dio = dio ?? Dio(),
       _downloader = downloader,
       _rootDirectoryProvider =
           rootDirectoryProvider ?? getApplicationSupportDirectory;

  final Dio _dio;
  final SermonAudioDownloader? _downloader;
  final Future<Directory> Function() _rootDirectoryProvider;

  final Map<String, SermonAudioCacheEntry> _entries =
      <String, SermonAudioCacheEntry>{};
  final Map<String, SermonAudioDownloadState> _activeStates =
      <String, SermonAudioDownloadState>{};
  final Map<String, CancelToken> _cancelTokens = <String, CancelToken>{};
  final Map<String, Future<File>> _inFlightDownloads = <String, Future<File>>{};
  final StreamController<String> _changesController =
      StreamController<String>.broadcast();
  final StreamController<SermonAudioCacheStats> _statsController =
      StreamController<SermonAudioCacheStats>.broadcast();

  bool _initialized = false;
  Future<void>? _initFuture;
  Directory? _cacheDir;
  bool _disposed = false;

  Future<void> ensureInitialized() {
    if (_initialized) {
      return Future.value();
    }
    return _initFuture ??= _initializeInternal().catchError((
      Object error,
      StackTrace stackTrace,
    ) {
      _initFuture = null;
      Error.throwWithStackTrace(error, stackTrace);
    });
  }

  Future<void> _initializeInternal() async {
    final dir = await _resolveCacheDir();
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }

    // Clean up stale partial files from interrupted sessions.
    await for (final entity in dir.list()) {
      if (entity is File && entity.path.endsWith('.part')) {
        try {
          await entity.delete();
        } catch (_) {}
      }
    }

    final indexFile = File(p.join(dir.path, 'index.json'));
    var dirty = false;
    if (await indexFile.exists()) {
      try {
        final raw = await indexFile.readAsString();
        final decoded = jsonDecode(raw);
        if (decoded is List) {
          for (final item in decoded) {
            if (item is Map) {
              final entry = SermonAudioCacheEntry.fromJson(
                item.map((k, v) => MapEntry(k.toString(), v)),
              );
              if (entry.sermonId.isEmpty || entry.fileName.isEmpty) {
                dirty = true;
                continue;
              }
              final file = File(p.join(dir.path, entry.fileName));
              if (await file.exists() && await file.length() > 0) {
                _entries[entry.sermonId] = entry;
              } else {
                dirty = true;
              }
            }
          }
        }
      } catch (_) {
        dirty = true;
      }
    }

    if (dirty) {
      await _persistIndex();
    }
    _initialized = true;
    _emitStats();
  }

  SermonAudioCacheStats get currentStats {
    var total = 0;
    for (final entry in _entries.values) {
      total += entry.sizeBytes;
    }
    return SermonAudioCacheStats(count: _entries.length, totalBytes: total);
  }

  Stream<SermonAudioCacheStats> watchStats() async* {
    await ensureInitialized();
    yield currentStats;
    yield* _statsController.stream;
  }

  Future<File?> resolveLocalFile(
    String sermonId, {
    String? expectedUrl,
  }) async {
    await ensureInitialized();
    final entry = _entries[sermonId];
    if (entry == null) {
      return null;
    }
    if (expectedUrl != null &&
        expectedUrl.isNotEmpty &&
        entry.audioUrl != expectedUrl) {
      return null;
    }
    final dir = await _resolveCacheDir();
    final file = File(p.join(dir.path, entry.fileName));
    if (await file.exists() && await file.length() > 0) {
      return file;
    }
    _entries.remove(sermonId);
    await _persistIndex();
    _emitChange(sermonId);
    _emitStats();
    return null;
  }

  SermonAudioDownloadState stateFor(String sermonId, {String? expectedUrl}) {
    final active = _activeStates[sermonId];
    if (active != null) {
      return active;
    }
    final entry = _entries[sermonId];
    if (entry == null) {
      return const SermonAudioDownloadState.notDownloaded();
    }
    if (expectedUrl != null &&
        expectedUrl.isNotEmpty &&
        entry.audioUrl != expectedUrl) {
      return const SermonAudioDownloadState.notDownloaded();
    }
    final dir = _cacheDir;
    final path = dir == null ? entry.fileName : p.join(dir.path, entry.fileName);
    return SermonAudioDownloadState.downloaded(
      filePath: path,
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
    final dir = await _resolveCacheDir();
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }

    final fileName = _fileNameFor(sermonId, audioUrl);
    final targetFile = File(p.join(dir.path, fileName));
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

      if (_downloader != null) {
        await _downloader(
          audioUrl,
          partFile.path,
          cancelToken: cancelToken,
          onReceiveProgress: handleProgress,
        );
      } else {
        await _dio.download(
          audioUrl,
          partFile.path,
          cancelToken: cancelToken,
          onReceiveProgress: handleProgress,
          deleteOnError: true,
        );
      }

      if (cancelToken.isCancelled) {
        await _deleteIfExists(partFile);
        _activeStates.remove(sermonId);
        _emitChange(sermonId);
        throw DioException.requestCancelled(
          requestOptions: RequestOptions(path: audioUrl),
          reason: 'Download cancelled',
        );
      }

      final length = await partFile.length();
      if (length <= 0) {
        await _deleteIfExists(partFile);
        throw const FileSystemException('Downloaded audio file is empty.');
      }

      // Remove old cached file if extension changed.
      final previousEntry = _entries[sermonId];
      if (previousEntry != null && previousEntry.fileName != fileName) {
        await _deleteIfExists(File(p.join(dir.path, previousEntry.fileName)));
      }
      await _deleteIfExists(targetFile);
      await partFile.rename(targetFile.path);

      _entries[sermonId] = SermonAudioCacheEntry(
        sermonId: sermonId,
        audioUrl: audioUrl,
        fileName: fileName,
        sizeBytes: length,
        downloadedAt: DateTime.now().toUtc(),
      );
      _activeStates.remove(sermonId);
      await _persistIndex();
      _emitChange(sermonId);
      _emitStats();
      return targetFile;
    } on DioException catch (error) {
      await _deleteIfExists(partFile);
      if (CancelToken.isCancel(error) || cancelToken.isCancelled) {
        _activeStates.remove(sermonId);
      } else {
        _activeStates[sermonId] = SermonAudioDownloadState.failed(
          error.message ?? 'Download failed',
        );
      }
      _emitChange(sermonId);
      rethrow;
    } catch (error) {
      await _deleteIfExists(partFile);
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
    final entry = _entries.remove(sermonId);
    if (entry != null) {
      final dir = await _resolveCacheDir();
      await _deleteIfExists(File(p.join(dir.path, entry.fileName)));
      await _persistIndex();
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
    final dir = await _resolveCacheDir();
    if (await dir.exists()) {
      await for (final entity in dir.list()) {
        if (entity is File) {
          await _deleteIfExists(entity);
        }
      }
    }
    _entries.clear();
    _activeStates.clear();
    await _persistIndex();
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

  Future<Directory> _resolveCacheDir() async {
    final existing = _cacheDir;
    if (existing != null) {
      return existing;
    }
    final root = await _rootDirectoryProvider();
    final dir = Directory(p.join(root.path, 'sermon_audio'));
    _cacheDir = dir;
    return dir;
  }

  Future<void> _persistIndex() async {
    final dir = await _resolveCacheDir();
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    final indexFile = File(p.join(dir.path, 'index.json'));
    final tmpFile = File('${indexFile.path}.tmp');
    final encoded = jsonEncode(
      _entries.values.map((entry) => entry.toJson()).toList(growable: false),
    );
    await tmpFile.writeAsString(encoded, flush: true);
    await _deleteIfExists(indexFile);
    await tmpFile.rename(indexFile.path);
  }

  String _fileNameFor(String sermonId, String audioUrl) {
    final safeId = sermonId.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    final uri = Uri.tryParse(audioUrl);
    final rawExt = uri == null ? '' : p.extension(uri.path).toLowerCase();
    const allowedExts = {'.mp3', '.m4a', '.aac', '.ogg', '.wav', '.opus'};
    final ext = allowedExts.contains(rawExt) ? rawExt : '.mp3';
    return '$safeId$ext';
  }

  Future<void> _deleteIfExists(File file) async {
    try {
      if (await file.exists()) {
        await file.delete();
      }
    } catch (_) {}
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

final sermonAudioCacheManagerProvider = Provider<SermonAudioCacheManager>((
  ref,
) {
  final manager = SermonAudioCacheManager();
  ref.onDispose(manager.dispose);
  return manager;
});

typedef SermonAudioDownloadQuery = ({String sermonId, String? audioUrl});

final sermonAudioDownloadProvider =
    StreamProvider.family<SermonAudioDownloadState, SermonAudioDownloadQuery>((
      ref,
      query,
    ) {
      return ref
          .watch(sermonAudioCacheManagerProvider)
          .watchState(query.sermonId, expectedUrl: query.audioUrl);
    });

final sermonAudioCacheStatsProvider = StreamProvider<SermonAudioCacheStats>((
  ref,
) {
  return ref.watch(sermonAudioCacheManagerProvider).watchStats();
});
