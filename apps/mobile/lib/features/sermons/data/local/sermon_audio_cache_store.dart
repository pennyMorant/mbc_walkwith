import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../domain/sermon_offline_audio.dart';
import 'sermon_audio_cache_models.dart';

/// The `<rootDirectory>/sermon_audio` folder and its `index.json`: which
/// sermons have a complete audio file on disk, and where that file lives.
class SermonAudioCacheStore {
  SermonAudioCacheStore({
    required Directory rootDirectory,
    required AppErrorReporter errorReporter,
  }) : _cacheDir = Directory(p.join(rootDirectory.path, 'sermon_audio')),
       _errorReporter = errorReporter;

  final Directory _cacheDir;
  final AppErrorReporter _errorReporter;

  final Map<String, SermonAudioCacheEntry> _entries =
      <String, SermonAudioCacheEntry>{};

  /// The last write [inOrder] started; the next one waits for it.
  Future<void> _writes = Future<void>.value();

  /// Runs [write] once every write started before it has ended. Whatever
  /// changes the folder or the index runs here, so two downloads that finish
  /// together install their files and save the index one after the other,
  /// and clearing every download waits for an install under way. [write]
  /// must not call [inOrder] itself.
  Future<T> inOrder<T>(Future<T> Function() write) {
    final next = _writes.then((_) => write());
    _writes = next.then<void>((_) {}, onError: (Object _) {});
    return next;
  }

  /// The entry for [sermonId], unless [expectedUrl] is given and the cached
  /// file was downloaded from a different URL.
  SermonAudioCacheEntry? matchingEntry(String sermonId, {String? expectedUrl}) {
    final entry = _entries[sermonId];
    if (entry == null || !isFrom(entry, expectedUrl)) {
      return null;
    }
    return entry;
  }

  /// Whether [entry] was downloaded from [expectedUrl]; true when no URL is
  /// given.
  static bool isFrom(SermonAudioCacheEntry entry, String? expectedUrl) {
    return expectedUrl == null ||
        expectedUrl.isEmpty ||
        entry.audioUrl == expectedUrl;
  }

  void put(SermonAudioCacheEntry entry) => _entries[entry.sermonId] = entry;

  SermonAudioCacheEntry? remove(String sermonId) => _entries.remove(sermonId);

  void clear() => _entries.clear();

  SermonAudioCacheStats get stats {
    var total = 0;
    for (final entry in _entries.values) {
      total += entry.sizeBytes;
    }
    return SermonAudioCacheStats(count: _entries.length, totalBytes: total);
  }

  File fileFor(String fileName) => File(p.join(_cacheDir.path, fileName));

  Future<void> ensureDirectory() async {
    final dir = _cacheDir;
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
  }

  /// Loads the index, dropping entries whose file is missing or empty, and
  /// removes partial downloads left by an interrupted session.
  ///
  /// The folder is in the App's own support directory, so a failure here
  /// means the device storage failed: it is reported and rethrown, and no
  /// entry is kept. It is reported as unexpected, so a caller that reports
  /// the rethrown error does not report it again.
  Future<void> load() async {
    try {
      await _load();
    } catch (error, stack) {
      _entries.clear();
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading the sermon audio cache',
      );
      rethrow;
    }
  }

  Future<void> _load() async {
    final dir = _cacheDir;
    await ensureDirectory();

    // Clean up stale partial files from interrupted sessions.
    await for (final entity in dir.list()) {
      if (entity is File && entity.path.endsWith('.part')) {
        await deleteIfExists(entity);
      }
    }

    final indexFile = File(p.join(dir.path, 'index.json'));
    var dirty = false;
    var damaged = false;
    if (await indexFile.exists()) {
      // A read the device refuses is not damage: the load fails and the
      // index on disk stays as it is for the next start (see load). So does
      // a check of a listed file that fails.
      final listed = _decodeIndex(await indexFile.readAsBytes());
      damaged = listed == null;
      for (final entry in listed ?? const <SermonAudioCacheEntry>[]) {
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

    if (damaged || dirty) {
      try {
        await inOrder(() async {
          if (damaged) {
            // The index is the only map from a sermon to its file: the
            // files it listed could never play or be removed again.
            await deleteAllFiles();
          }
          await persist();
        });
      } on FileSystemException catch (error, stack) {
        // A full disk: the entries read are right, and the next save drops
        // the others from the index on disk (the next load drops them too).
        // A damaged index already went with the files.
        _errorReporter.report(
          error,
          stack,
          context: 'saving the sermon audio cache index',
        );
      }
    }
  }

  /// The entries the index [bytes] list; null when it is damaged. The App
  /// wrote this index as a list, so one it cannot decode as a list was
  /// damaged: it is reported, and [_load] removes the audio files with it
  /// and starts again from an empty index.
  List<SermonAudioCacheEntry>? _decodeIndex(List<int> bytes) {
    try {
      final decoded = jsonDecode(utf8.decode(bytes));
      if (decoded is! List) {
        throw const FormatException(
          'The sermon audio cache index is not a list.',
        );
      }
      return [
        for (final item in decoded)
          if (item is Map)
            SermonAudioCacheEntry.fromJson(
              item.map((k, v) => MapEntry(k.toString(), v)),
            ),
      ];
    } catch (error, stack) {
      _errorReporter.report(
        error,
        stack,
        context: 'reading the sermon audio cache index',
      );
      return null;
    }
  }

  /// Saves the index. Run it in [inOrder]: every save writes the same
  /// temporary file.
  Future<void> persist() async {
    await ensureDirectory();
    final indexFile = File(p.join(_cacheDir.path, 'index.json'));
    final tmpFile = File('${indexFile.path}.tmp');
    final encoded = jsonEncode(
      _entries.values.map((entry) => entry.toJson()).toList(growable: false),
    );
    await tmpFile.writeAsString(encoded, flush: true);
    await deleteIfExists(indexFile);
    await tmpFile.rename(indexFile.path);
  }

  /// Moves a finished `.part` download to [fileName] in the cache folder.
  /// Run it in [inOrder].
  Future<void> installFile(
    String sermonId, {
    required String fileName,
    required File partFile,
  }) async {
    // Remove old cached file if extension changed.
    final previousEntry = _entries[sermonId];
    if (previousEntry != null && previousEntry.fileName != fileName) {
      await deleteIfExists(fileFor(previousEntry.fileName));
    }
    final targetFile = fileFor(fileName);
    await deleteIfExists(targetFile);
    await partFile.rename(targetFile.path);
  }

  /// Deletes every file in the cache folder, including the index itself.
  /// Run it in [inOrder].
  Future<void> deleteAllFiles() async {
    final dir = _cacheDir;
    if (await dir.exists()) {
      await for (final entity in dir.list()) {
        if (entity is File) {
          await deleteIfExists(entity);
        }
      }
    }
  }

  String fileNameFor(String sermonId, String audioUrl) {
    final safeId = sermonId.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    final uri = Uri.tryParse(audioUrl);
    final rawExt = uri == null ? '' : p.extension(uri.path).toLowerCase();
    const allowedExts = {'.mp3', '.m4a', '.aac', '.ogg', '.wav', '.opus'};
    final ext = allowedExts.contains(rawExt) ? rawExt : '.mp3';
    return '$safeId$ext';
  }

  /// Deletes [file] when it is there. A file the App cannot delete from its
  /// own folder stays behind and is reported; callers carry on, since the
  /// index decides what counts as downloaded.
  Future<void> deleteIfExists(File file) async {
    try {
      await file.delete();
    } on PathNotFoundException {
      // Already gone.
    } on FileSystemException catch (error, stack) {
      _errorReporter.report(
        error,
        stack,
        context: 'deleting a sermon audio cache file',
      );
    }
  }
}
