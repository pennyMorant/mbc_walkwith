import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart' as sqflite;

import '../diagnostics/app_error_reporter.dart';
import 'content_pack_installer.dart';
import 'content_pack_models.dart';

export 'content_pack_installer.dart'
    show ContentPackException, PackChecksumVerifier;

typedef ReadOnlyDatabaseOpener = Future<sqflite.Database> Function(String path);

class ContentPackManager {
  /// Installs and opens packs under `content_packs/` in [rootDirectory].
  ContentPackManager({
    required Directory rootDirectory,
    required AppErrorReporter errorReporter,
    AssetBundle? assetBundle,
    Dio? dio,
    ReadOnlyDatabaseOpener? databaseOpener,
    PackChecksumVerifier? checksumVerifier,
    this.bundledManifestAssetPath = 'assets/bible_packs/manifest.json',
    this.maxOpenConnections = 4,
  }) : _errorReporter = errorReporter,
       _assetBundle = assetBundle ?? rootBundle,
       _dio = dio ?? Dio(),
       _databaseOpener = databaseOpener ?? sqflite.openReadOnlyDatabase {
    _installer = ContentPackInstaller(
      assetBundle: _assetBundle,
      dio: _dio,
      rootDirectory: rootDirectory,
      checksumVerifier: checksumVerifier,
    );
  }

  final AppErrorReporter _errorReporter;
  final AssetBundle _assetBundle;
  final Dio _dio;
  final ReadOnlyDatabaseOpener _databaseOpener;
  late final ContentPackInstaller _installer;
  final String bundledManifestAssetPath;
  final int maxOpenConnections;

  final LinkedHashMap<String, sqflite.Database> _openPool =
      LinkedHashMap<String, sqflite.Database>();
  final Map<String, Future<File>> _inFlightInstalls = <String, Future<File>>{};
  final Map<String, ContentPackDescriptor> _descriptors =
      <String, ContentPackDescriptor>{};

  Future<void>? _manifestLoad;

  /// Loads the bundled manifest once. The manifest ships inside the App, so a
  /// missing or broken one is a build defect: it is reported once and every
  /// lookup fails with the same [ContentPackException], instead of the cause
  /// being swallowed and the Bible finding no packs.
  Future<void> ensureManifestLoaded() {
    return _manifestLoad ??= _loadBundledManifest();
  }

  Future<void> _loadBundledManifest() async {
    try {
      final raw = await _assetBundle.loadString(bundledManifestAssetPath);
      final decoded = jsonDecode(raw);
      if (decoded is! Map) {
        throw const FormatException('The manifest is not a JSON object.');
      }
      _registerManifest(
        ContentPackManifest.fromJson(
          decoded.map((k, v) => MapEntry(k.toString(), v)),
        ),
      );
    } catch (error, stack) {
      _errorReporter.report(
        error,
        stack,
        context: 'loading the bundled content pack manifest',
      );
      throw ContentPackException(
        'The bundled content pack manifest $bundledManifestAssetPath '
        'could not be loaded.',
      );
    }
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
    final target = await _installer.packFile(descriptor);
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

    final target = await _installer.packFile(descriptor);
    if (await target.exists() && await _installer.hasValidDatabase(target)) {
      return target;
    }

    final existingJob = _inFlightInstalls[packId];
    if (existingJob != null) {
      return existingJob;
    }

    final job = _installer.install(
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
    final dir = await _installer.kindDirectory(descriptor.kind);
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
}
