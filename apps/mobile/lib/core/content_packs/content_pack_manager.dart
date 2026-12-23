import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart' as sqflite;

import 'content_pack_models.dart';

typedef PackChecksumVerifier = bool Function(
  List<int> compressedBytes,
  String expectedSha256,
);

typedef ReadOnlyDatabaseOpener = Future<sqflite.Database> Function(String path);

class ContentPackException implements Exception {
  const ContentPackException(this.message);

  final String message;

  @override
  String toString() => 'ContentPackException: $message';
}

class ContentPackManager {
  ContentPackManager({
    AssetBundle? assetBundle,
    Dio? dio,
    Future<Directory> Function()? rootDirectoryProvider,
    ReadOnlyDatabaseOpener? databaseOpener,
    PackChecksumVerifier? checksumVerifier,
    this.bundledManifestAssetPath = 'assets/bible_packs/manifest.json',
    this.maxOpenConnections = 4,
  }) : _assetBundle = assetBundle ?? rootBundle,
       _dio = dio ?? Dio(),
       _rootDirectoryProvider =
           rootDirectoryProvider ?? getApplicationSupportDirectory,
       _databaseOpener = databaseOpener ?? sqflite.openReadOnlyDatabase,
       _checksumVerifier = checksumVerifier;

  final AssetBundle _assetBundle;
  final Dio _dio;
  final Future<Directory> Function() _rootDirectoryProvider;
  final ReadOnlyDatabaseOpener _databaseOpener;
  final PackChecksumVerifier? _checksumVerifier;
  final String bundledManifestAssetPath;
  final int maxOpenConnections;

  final LinkedHashMap<String, sqflite.Database> _openPool =
      LinkedHashMap<String, sqflite.Database>();
  final Map<String, Future<File>> _inFlightInstalls = <String, Future<File>>{};
  final Map<String, ContentPackDescriptor> _descriptors =
      <String, ContentPackDescriptor>{};

  bool _manifestLoaded = false;

  Future<void> ensureManifestLoaded() async {
    if (_manifestLoaded) {
      return;
    }
    try {
      final raw = await _assetBundle.loadString(bundledManifestAssetPath);
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, Object?>) {
        _registerManifest(ContentPackManifest.fromJson(decoded));
      } else if (decoded is Map) {
        _registerManifest(
          ContentPackManifest.fromJson(
            decoded.map((k, v) => MapEntry(k.toString(), v)),
          ),
        );
      }
    } catch (_) {
      // Allow programmatic registration in tests or fallback when manifest is absent.
    }
    _manifestLoaded = true;
  }

  void registerDescriptor(ContentPackDescriptor descriptor) {
    _descriptors[descriptor.packId] = descriptor;
  }

  void _registerManifest(ContentPackManifest manifest) {
    for (final pack in manifest.packs) {
      _descriptors[pack.packId] = pack;
    }
  }

  Future<void> refreshRemoteManifest(List<String> manifestUrls) async {
    await ensureManifestLoaded();
    for (final url in manifestUrls) {
      try {
        final response = await _dio.get<Object?>(url);
        final data = response.data;
        if (data is String) {
          final decoded = jsonDecode(data);
          if (decoded is Map) {
            _registerManifest(
              ContentPackManifest.fromJson(
                decoded.map((k, v) => MapEntry(k.toString(), v)),
              ),
            );
            return;
          }
        } else if (data is Map) {
          _registerManifest(
            ContentPackManifest.fromJson(
              data.map((k, v) => MapEntry(k.toString(), v)),
            ),
          );
          return;
        }
      } catch (_) {
        // Try next mirror URL.
      }
    }
  }

  Future<List<ContentPackDescriptor>> listPacks({ContentPackKind? kind}) async {
    await ensureManifestLoaded();
    final values = _descriptors.values;
    if (kind == null) {
      return values.toList(growable: false);
    }
    return values.where((pack) => pack.kind == kind).toList(growable: false);
  }

  Future<ContentPackDescriptor?> getDescriptor(String packId) async {
    await ensureManifestLoaded();
    return _descriptors[packId];
  }

  Future<bool> isInstalled(String packId) async {
    final descriptor = await getDescriptor(packId);
    if (descriptor == null) {
      return false;
    }
    final target = await _packFile(descriptor);
    return target.exists();
  }

  Future<File> ensureInstalled(
    String packId, {
    void Function(int received, int total)? onDownloadProgress,
  }) async {
    await ensureManifestLoaded();
    final descriptor = _descriptors[packId];
    if (descriptor == null) {
      throw ContentPackException('Unknown content pack: $packId');
    }

    final target = await _packFile(descriptor);
    if (await target.exists() && await _hasValidSqliteHeader(target)) {
      return target;
    }

    final existingJob = _inFlightInstalls[packId];
    if (existingJob != null) {
      return existingJob;
    }

    final job = _installPack(
      descriptor,
      target,
      onDownloadProgress: onDownloadProgress,
    );
    _inFlightInstalls[packId] = job;
    try {
      return await job;
    } finally {
      _inFlightInstalls.remove(packId);
    }
  }

  Future<sqflite.Database> openReadOnly(String packId) async {
    final cached = _openPool.remove(packId);
    if (cached != null) {
      if (cached.isOpen) {
        _openPool[packId] = cached;
        return cached;
      }
    }

    final file = await ensureInstalled(packId);
    final db = await _databaseOpener(file.path);
    _openPool[packId] = db;

    while (_openPool.length > maxOpenConnections) {
      final oldestKey = _openPool.keys.first;
      final oldestDb = _openPool.remove(oldestKey);
      if (oldestDb != null && oldestDb.isOpen) {
        await oldestDb.close();
      }
    }

    return db;
  }

  Future<void> uninstallPack(String packId) async {
    final openDb = _openPool.remove(packId);
    if (openDb != null && openDb.isOpen) {
      await openDb.close();
    }
    final descriptor = await getDescriptor(packId);
    if (descriptor == null) {
      return;
    }
    final dir = await _kindDirectory(descriptor.kind);
    if (!await dir.exists()) {
      return;
    }
    final prefix = '${descriptor.packId}_v';
    await for (final entity in dir.list()) {
      if (entity is File && p.basename(entity.path).startsWith(prefix)) {
        await entity.delete();
      }
    }
  }

  Future<void> closeAll() async {
    final databases = _openPool.values.toList(growable: false);
    _openPool.clear();
    for (final db in databases) {
      if (db.isOpen) {
        await db.close();
      }
    }
  }

  Future<File> _installPack(
    ContentPackDescriptor descriptor,
    File target, {
    void Function(int received, int total)? onDownloadProgress,
  }) async {
    await target.parent.create(recursive: true);

    final List<int> compressedBytes;
    if (descriptor.isBundled) {
      final byteData = await _assetBundle.load(descriptor.bundledAssetPath!);
      compressedBytes = byteData.buffer.asUint8List(
        byteData.offsetInBytes,
        byteData.lengthInBytes,
      );
    } else if (descriptor.isDownloadable) {
      compressedBytes = await _downloadWithFallback(
        descriptor.downloadUrls,
        onDownloadProgress: onDownloadProgress,
      );
    } else {
      throw ContentPackException(
        'Pack ${descriptor.packId} has neither a bundled asset nor download URLs.',
      );
    }

    if (descriptor.sha256 != null &&
        descriptor.sha256!.isNotEmpty &&
        _checksumVerifier != null &&
        !_checksumVerifier(compressedBytes, descriptor.sha256!)) {
      throw ContentPackException(
        'Checksum verification failed for pack ${descriptor.packId}.',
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
    await _cleanupOldVersions(descriptor, keepFileName: p.basename(target.path));
    return target;
  }

  Future<List<int>> _downloadWithFallback(
    List<String> urls, {
    void Function(int received, int total)? onDownloadProgress,
  }) async {
    Object? lastError;
    for (final url in urls) {
      try {
        final response = await _dio.get<List<int>>(
          url,
          options: Options(responseType: ResponseType.bytes),
          onReceiveProgress: onDownloadProgress,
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
    final dir = await _kindDirectory(descriptor.kind);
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
          } catch (_) {
            // Ignore cleanup errors for stale files.
          }
        }
      }
    }
  }

  Future<Directory> _kindDirectory(ContentPackKind kind) async {
    final root = await _rootDirectoryProvider();
    return Directory(p.join(root.path, 'content_packs', kind.storageValue));
  }

  Future<File> _packFile(ContentPackDescriptor descriptor) async {
    final dir = await _kindDirectory(descriptor.kind);
    final safeVersion = descriptor.version.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    return File(p.join(dir.path, '${descriptor.packId}_v$safeVersion.db'));
  }

  Future<bool> _hasValidSqliteHeader(File file) async {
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
    } catch (_) {
      return false;
    }
  }

  bool _bytesHaveSqliteHeader(List<int> bytes) {
    const sqliteMagic = <int>[
      0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66,
      0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00,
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
