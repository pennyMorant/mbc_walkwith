import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

import 'sermon_audio_cache_models.dart';

/// The `<rootDirectory>/sermon_audio` folder and its `index.json`: which
/// sermons have a complete audio file on disk, and where that file lives.
class SermonAudioCacheStore {
  SermonAudioCacheStore({required Directory rootDirectory})
    : _cacheDir = Directory(p.join(rootDirectory.path, 'sermon_audio'));

  final Directory _cacheDir;

  final Map<String, SermonAudioCacheEntry> _entries =
      <String, SermonAudioCacheEntry>{};

  /// The entry for [sermonId], unless [expectedUrl] is given and the cached
  /// file was downloaded from a different URL.
  SermonAudioCacheEntry? matchingEntry(String sermonId, {String? expectedUrl}) {
    final entry = _entries[sermonId];
    if (entry == null) {
      return null;
    }
    if (expectedUrl != null &&
        expectedUrl.isNotEmpty &&
        entry.audioUrl != expectedUrl) {
      return null;
    }
    return entry;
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
  Future<void> load() async {
    final dir = _cacheDir;
    await ensureDirectory();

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
      await persist();
    }
  }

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

  Future<void> deleteIfExists(File file) async {
    try {
      if (await file.exists()) {
        await file.delete();
      }
    } catch (_) {}
  }
}
