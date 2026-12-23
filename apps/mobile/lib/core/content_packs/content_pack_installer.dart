import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;

import 'content_pack_models.dart';

class ContentPackException implements Exception {
  const ContentPackException(this.message);

  final String message;

  @override
  String toString() => 'ContentPackException: $message';
}

/// Writes content pack databases to disk: where each pack's file lives,
/// installing it from the bundled asset or a download mirror, checking it,
/// and removing older versions.
class ContentPackInstaller {
  ContentPackInstaller({
    required AssetBundle assetBundle,
    required Dio dio,
    required Directory rootDirectory,
  }) : _assetBundle = assetBundle,
       _dio = dio,
       _rootDirectory = rootDirectory;

  final AssetBundle _assetBundle;
  final Dio _dio;
  final Directory _rootDirectory;

  /// Installs [descriptor] at [target] from its bundled asset or the first
  /// download mirror that answers, after checking its SQLite header.
  Future<File> install(ContentPackDescriptor descriptor, File target) async {
    await target.parent.create(recursive: true);

    final List<int> compressedBytes;
    if (descriptor.isBundled) {
      final byteData = await _assetBundle.load(descriptor.bundledAssetPath!);
      compressedBytes = byteData.buffer.asUint8List(
        byteData.offsetInBytes,
        byteData.lengthInBytes,
      );
    } else if (descriptor.isDownloadable) {
      compressedBytes = await _downloadWithFallback(descriptor.downloadUrls);
    } else {
      throw ContentPackException(
        'Pack ${descriptor.packId} has neither a bundled asset nor download URLs.',
      );
    }

    final rawDbBytes = gzip.decode(compressedBytes);
    if (!_bytesHaveSqliteHeader(rawDbBytes)) {
      throw ContentPackException(
        'Decompressed payload for ${descriptor.packId} is not a valid SQLite database.',
      );
    }

    final tmpFile = File('${target.path}.tmp');
    await tmpFile.writeAsBytes(rawDbBytes, flush: true);
    if (await target.exists()) {
      await target.delete();
    }
    await tmpFile.rename(target.path);
    await _cleanupOldVersions(
      descriptor,
      keepFileName: p.basename(target.path),
    );
    return target;
  }

  Future<List<int>> _downloadWithFallback(List<String> urls) async {
    Object? lastError;
    for (final url in urls) {
      try {
        final response = await _dio.get<List<int>>(
          url,
          options: Options(responseType: ResponseType.bytes),
        );
        final data = response.data;
        if (data != null && data.isNotEmpty) {
          return data;
        }
      } catch (error) {
        lastError = error;
      }
    }
    throw ContentPackException(
      'Failed to download pack from all mirrors: $lastError',
    );
  }

  Future<void> _cleanupOldVersions(
    ContentPackDescriptor descriptor, {
    required String keepFileName,
  }) async {
    final dir = _kindDirectory(descriptor.kind);
    if (!await dir.exists()) {
      return;
    }
    final prefix = '${descriptor.packId}_v';
    await for (final entity in dir.list()) {
      if (entity is File) {
        final name = p.basename(entity.path);
        if (name.startsWith(prefix) && name != keepFileName) {
          try {
            await entity.delete();
          } on FileSystemException {
            // The new version is installed; a stale file that stays behind
            // only takes space and is tried again after the next install.
          }
        }
      }
    }
  }

  Directory _kindDirectory(ContentPackKind kind) {
    return Directory(
      p.join(_rootDirectory.path, 'content_packs', kind.storageValue),
    );
  }

  File packFile(ContentPackDescriptor descriptor) {
    final dir = _kindDirectory(descriptor.kind);
    final safeVersion = descriptor.version.replaceAll(
      RegExp(r'[^a-zA-Z0-9._-]'),
      '_',
    );
    return File(p.join(dir.path, '${descriptor.packId}_v$safeVersion.db'));
  }

  Future<bool> hasValidDatabase(File file) async {
    try {
      final length = await file.length();
      if (length < 16) {
        return false;
      }
      final raf = await file.open();
      try {
        final header = await raf.read(16);
        return _bytesHaveSqliteHeader(header);
      } finally {
        await raf.close();
      }
    } on FileSystemException {
      // A file that cannot be read is not a usable pack; it is reinstalled.
      return false;
    }
  }

  bool _bytesHaveSqliteHeader(List<int> bytes) {
    const sqliteMagic = <int>[
      0x53,
      0x51,
      0x4c,
      0x69,
      0x74,
      0x65,
      0x20,
      0x66,
      0x6f,
      0x72,
      0x6d,
      0x61,
      0x74,
      0x20,
      0x33,
      0x00,
    ];
    if (bytes.length < sqliteMagic.length) {
      return false;
    }
    for (var i = 0; i < sqliteMagic.length; i++) {
      if (bytes[i] != sqliteMagic[i]) {
        return false;
      }
    }
    return true;
  }
}
