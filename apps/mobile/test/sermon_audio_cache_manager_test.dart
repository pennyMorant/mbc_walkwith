import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_actions.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermon_audio_cache_manager.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:path/path.dart' as p;

void main() {
  late Directory tempDir;
  late LocalAppErrorReporter reporter;

  setUp(() async {
    tempDir = await Directory.systemTemp.createTemp('sermon_audio_cache_test_');
    reporter = LocalAppErrorReporter(logToConsole: false);
  });

  tearDown(() async {
    if (await tempDir.exists()) {
      await tempDir.delete(recursive: true);
    }
  });

  Sermon buildSermon({
    String id = 'sermon-1',
    String? audioUrl = 'http://localhost/audio/sermon-1.mp3',
  }) {
    return Sermon(
      id: id,
      title: 'Test Sermon',
      speaker: 'Pastor',
      date: '2026-12-20',
      series: 'Grace',
      summary: 'Summary',
      primaryReference: 'Rom 8:28',
      duration: const Duration(minutes: 40),
      outline: const [],
      references: const [],
      audioUrl: audioUrl,
    );
  }

  test('startup loads the index and removes interrupted downloads', () async {
    final cacheDir = Directory('${tempDir.path}/sermon_audio')..createSync();
    File('${cacheDir.path}/sermon-1.mp3').writeAsBytesSync(List.filled(64, 1));
    File('${cacheDir.path}/sermon-2.mp3.part').writeAsBytesSync([1, 2, 3]);
    File('${cacheDir.path}/index.json').writeAsStringSync(
      '[{"sermonId":"sermon-1","audioUrl":"http://localhost/audio/sermon-1.mp3",'
      '"fileName":"sermon-1.mp3","sizeBytes":64,'
      '"downloadedAt":"2026-12-20T00:00:00Z"}]',
    );

    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
    );
    addTearDown(manager.dispose);
    await manager.ensureInitialized();

    expect(File('${cacheDir.path}/sermon-2.mp3.part').existsSync(), isFalse);
    expect(manager.currentStats.count, 1);
    final state = manager.stateFor(
      'sermon-1',
      expectedUrl: 'http://localhost/audio/sermon-1.mp3',
    );
    expect(state.isDownloaded, isTrue);
    expect(state.filePath, '${cacheDir.path}/sermon-1.mp3');
    expect(reporter.recentReports, isEmpty);
  });

  for (final (label, damagedIndex) in [
    ('cut short', '[{"sermonId":'),
    ('not a list', '{}'),
  ]) {
    test('a damaged index ($label) is reported and replaced by an empty one, '
        'and the audio files it listed are removed', () async {
      final cacheDir = Directory('${tempDir.path}/sermon_audio')..createSync();
      File('${cacheDir.path}/sermon-1.mp3').writeAsBytesSync([1, 1, 1, 1]);
      File('${cacheDir.path}/sermon-2.m4a').writeAsBytesSync([2, 2, 2, 2]);
      File('${cacheDir.path}/index.json').writeAsStringSync(damagedIndex);

      final manager = SermonAudioCacheManager(
        rootDirectory: tempDir,
        errorReporter: reporter,
      );
      addTearDown(manager.dispose);
      await manager.ensureInitialized();

      expect(manager.currentStats.count, 0);
      // Nothing maps a sermon to these files any more: none stays behind,
      // unlisted and out of reach of Clear all.
      expect(cacheDir.listSync().map((entity) => p.basename(entity.path)), [
        'index.json',
      ]);
      expect(File('${cacheDir.path}/index.json').readAsStringSync(), '[]');
      expect(
        reporter.recentReports.single.context,
        'reading the sermon audio cache index',
      );
      expect(reporter.recentReports.single.errorType, 'FormatException');
    });
  }

  test('an index the device cannot read is kept for the next start', () async {
    final cacheDir = Directory('${tempDir.path}/sermon_audio')..createSync();
    File('${cacheDir.path}/sermon-1.mp3').writeAsBytesSync(List.filled(64, 1));
    final index = File('${cacheDir.path}/index.json')
      ..writeAsStringSync(
        '[{"sermonId":"sermon-1","audioUrl":"http://localhost/audio/sermon-1.mp3",'
        '"fileName":"sermon-1.mp3","sizeBytes":64,'
        '"downloadedAt":"2026-12-20T00:00:00Z"}]',
      );
    // The device refuses the read, as storage that is briefly unavailable
    // does: that is not a damaged index.
    Process.runSync('chmod', ['000', index.path]);
    addTearDown(() => Process.runSync('chmod', ['644', index.path]));
    if (_canRead(index)) {
      // Root ignores the permission bits, as on some CI runners.
      markTestSkipped('The index stays readable to this user after chmod.');
      return;
    }

    final unreadable = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
    );
    addTearDown(unreadable.dispose);
    // Works as nothing downloaded this run, as any cache that cannot load.
    await unreadable.ensureInitialized();
    expect(
      await unreadable.resolveLocalFile(
        'sermon-1',
        expectedUrl: 'http://localhost/audio/sermon-1.mp3',
      ),
      isNull,
    );
    expect(reporter.recentReports, hasLength(1));

    Process.runSync('chmod', ['644', index.path]);
    final nextStart = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
    );
    addTearDown(nextStart.dispose);
    await nextStart.ensureInitialized();
    expect(nextStart.currentStats.count, 1);
  }, testOn: 'mac-os || linux');

  test('a cache that cannot be loaded is reported once and works as empty '
      'until the App starts again', () async {
    // A file where the root directory should be makes the load fail.
    final blocked = File('${tempDir.path}/blocked')..writeAsStringSync('x');
    var fetched = false;
    final manager = SermonAudioCacheManager(
      rootDirectory: Directory(blocked.path),
      errorReporter: reporter,
      downloader:
          (
            url,
            savePath, {
            required cancelToken,
            required onReceiveProgress,
          }) async {
            fetched = true;
          },
    );
    addTearDown(manager.dispose);
    final actions = SermonOfflineAudioActions(
      cache: manager,
      errorReporter: reporter,
    );
    final sermon = buildSermon();

    await manager.ensureInitialized();
    // Every row and every play: the sermon streams.
    for (var attempt = 0; attempt < 3; attempt += 1) {
      expect(
        await manager.resolveLocalFile(sermon.id, expectedUrl: sermon.audioUrl),
        isNull,
      );
      expect(
        (await manager
                .watchState(sermon.id, expectedUrl: sermon.audioUrl)
                .first)
            .status,
        SermonAudioDownloadStatus.notDownloaded,
      );
    }
    expect(await manager.watchStats().first, SermonAudioCacheStats.empty);

    // Nothing is written: the screens show their failure copy.
    expect(await actions.download(sermon), SermonOfflineDownloadResult.failed);
    expect(await actions.delete(sermon.id), isFalse);
    expect(await actions.clearAll(), isFalse);
    expect(fetched, isFalse);

    expect(reporter.recentReports.map((report) => report.context), [
      'loading the sermon audio cache',
    ]);
  });

  test('an index whose cleanup cannot be saved still plays its downloads', () async {
    final cacheDir = Directory('${tempDir.path}/sermon_audio')..createSync();
    File('${cacheDir.path}/sermon-1.mp3').writeAsBytesSync(List.filled(64, 1));
    // sermon-2's file is gone, and a full disk keeps the index from being
    // saved without it.
    File('${cacheDir.path}/index.json').writeAsStringSync(
      '[{"sermonId":"sermon-1","audioUrl":"http://localhost/audio/sermon-1.mp3",'
      '"fileName":"sermon-1.mp3","sizeBytes":64,'
      '"downloadedAt":"2026-12-20T00:00:00Z"},'
      '{"sermonId":"sermon-2","audioUrl":"http://localhost/audio/sermon-2.mp3",'
      '"fileName":"sermon-2.mp3","sizeBytes":64,'
      '"downloadedAt":"2026-12-20T00:00:00Z"}]',
    );
    Directory('${cacheDir.path}/index.json.tmp').createSync();

    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
    );
    addTearDown(manager.dispose);

    expect(
      (await manager.resolveLocalFile('sermon-1'))?.path,
      '${cacheDir.path}/sermon-1.mp3',
    );
    expect(manager.currentStats.count, 1);
    expect(reporter.recentReports.map((report) => report.context), [
      'saving the sermon audio cache index',
    ]);
  });

  test('downloads, resolves local file, persists index, and deletes', () async {
    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
      downloader:
          (
            url,
            savePath, {
            required cancelToken,
            required onReceiveProgress,
          }) async {
            onReceiveProgress(50, 100);
            await File(savePath)
                .writeAsBytes(List<int>.filled(256, 7), flush: true);
            onReceiveProgress(100, 100);
          },
    );
    addTearDown(manager.dispose);

    final sermon = buildSermon();
    final file = await manager.download(sermon);
    expect(await file.exists(), isTrue);
    expect(await file.length(), 256);

    final resolved = await manager.resolveLocalFile(
      sermon.id,
      expectedUrl: sermon.audioUrl,
    );
    expect(resolved?.path, file.path);
    expect(manager.currentStats.count, 1);
    expect(manager.currentStats.totalBytes, 256);

    // Reloading a fresh manager restores the persisted index.
    final reloaded = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
    );
    addTearDown(reloaded.dispose);
    final restoredFile = await reloaded.resolveLocalFile(
      sermon.id,
      expectedUrl: sermon.audioUrl,
    );
    expect(restoredFile?.path, file.path);

    await reloaded.delete(sermon.id);
    expect(await file.exists(), isFalse);
    expect(reloaded.currentStats.count, 0);
  });

  group('a sermon whose audio URL changed', () {
    const newUrl = 'http://localhost/audio/sermon-1-v2.mp3';

    Future<(SermonAudioCacheManager, File)> downloaded() async {
      final manager = SermonAudioCacheManager(
        rootDirectory: tempDir,
        errorReporter: reporter,
        downloader:
            (
              url,
              savePath, {
              required cancelToken,
              required onReceiveProgress,
            }) async {
              await File(savePath).writeAsBytes([5, 5, 5, 5], flush: true);
            },
      );
      addTearDown(manager.dispose);
      final file = await manager.download(buildSermon());
      expect(manager.currentStats.count, 1);
      return (manager, file);
    }

    test('streams and drops its old download, file and all', () async {
      final (manager, file) = await downloaded();

      expect(
        await manager.resolveLocalFile('sermon-1', expectedUrl: newUrl),
        isNull,
      );
      expect(manager.currentStats.count, 0);
      expect(file.existsSync(), isFalse);
      expect(reporter.recentReports, isEmpty);

      // The index saved without it: the next start does not count it.
      final nextStart = SermonAudioCacheManager(
        rootDirectory: tempDir,
        errorReporter: reporter,
      );
      addTearDown(nextStart.dispose);
      await nextStart.ensureInitialized();
      expect(nextStart.currentStats.count, 0);
    });

    test('reports an index that cannot be saved without it, and still '
        'streams', () async {
      final (manager, file) = await downloaded();
      // A full disk keeps the index from being saved.
      Directory('${file.parent.path}/index.json.tmp').createSync();

      expect(
        await manager.resolveLocalFile('sermon-1', expectedUrl: newUrl),
        isNull,
      );
      expect(manager.currentStats.count, 0);
      expect(reporter.recentReports.map((report) => report.context), [
        'dropping outdated sermon audio',
      ]);
    });
  });

  test('cancels in-flight download and cleans up partial file', () async {
    final started = Completer<void>();
    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
      downloader:
          (
            url,
            savePath, {
            required cancelToken,
            required onReceiveProgress,
          }) async {
            await File(savePath).writeAsBytes(const [1, 2, 3], flush: true);
            started.complete();
            await cancelToken.whenCancel;
            throw DioException.requestCancelled(
              requestOptions: RequestOptions(path: url),
              reason: 'cancelled',
            );
          },
    );
    addTearDown(manager.dispose);

    final sermon = buildSermon(id: 'sermon-cancel');
    final future = manager.download(sermon);
    await started.future;
    manager.cancelDownload(sermon.id);

    await expectLater(future, throwsA(isA<DioException>()));
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
    expect(await manager.resolveLocalFile(sermon.id), isNull);
    // A cancelled download is not a failure.
    expect(reporter.recentReports, isEmpty);
  });

  test('a network failure is not reported; a broken download is', () async {
    Object? failure;
    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
      downloader:
          (
            url,
            savePath, {
            required cancelToken,
            required onReceiveProgress,
          }) async {
            if (failure case final error?) throw error;
            // The server answered with an empty file.
            await File(savePath).writeAsBytes(const [], flush: true);
          },
    );
    addTearDown(manager.dispose);
    final sermon = buildSermon(id: 'sermon-failing');

    failure = DioException.connectionError(
      requestOptions: RequestOptions(path: sermon.audioUrl!),
      reason: 'offline',
    );
    await expectLater(manager.download(sermon), throwsA(isA<DioException>()));
    expect(reporter.recentReports, isEmpty);

    failure = null;
    await expectLater(
      manager.download(sermon),
      throwsA(isA<FileSystemException>()),
    );
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.failed,
    );
    expect(reporter.recentReports.single.context, 'downloading sermon audio');
  });

  test('a full disk while the audio is written is reported, though Dio '
      'wraps it', () async {
    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
      downloader:
          (
            url,
            savePath, {
            required cancelToken,
            required onReceiveProgress,
          }) async {
            // What Dio's download throws when writing a chunk fails.
            throw DioException(
              requestOptions: RequestOptions(path: url),
              error: FileSystemException(
                'writeFrom failed',
                savePath,
                const OSError('No space left on device', 28),
              ),
            );
          },
    );
    addTearDown(manager.dispose);
    final sermon = buildSermon(id: 'sermon-disk-full');

    await expectLater(manager.download(sermon), throwsA(isA<DioException>()));

    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.failed,
    );
    expect(reporter.recentReports.single.context, 'downloading sermon audio');
    expect(reporter.recentReports.single.errorType, 'FileSystemException');
  });

  test('a download cancelled as its write fails ends cancelled, and the full '
      'disk is still reported', () async {
    final started = Completer<void>();
    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
      downloader:
          (
            url,
            savePath, {
            required cancelToken,
            required onReceiveProgress,
          }) async {
            started.complete();
            await cancelToken.whenCancel;
            // Writing the last chunk fails as the member cancels.
            throw DioException(
              requestOptions: RequestOptions(path: url),
              error: FileSystemException(
                'writeFrom failed',
                savePath,
                const OSError('No space left on device', 28),
              ),
            );
          },
    );
    addTearDown(manager.dispose);
    final actions = SermonOfflineAudioActions(
      cache: manager,
      errorReporter: reporter,
    );
    final sermon = buildSermon(id: 'sermon-cancel-disk-full');

    final result = actions.download(sermon);
    await started.future;
    actions.cancelDownload(sermon.id);

    expect(await result, SermonOfflineDownloadResult.cancelled);
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
    expect(reporter.recentReports.map((report) => report.errorType), [
      'FileSystemException',
    ]);
  });

  test('clearAll removes all cached files and resets stats', () async {
    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
      downloader:
          (
            url,
            savePath, {
            required cancelToken,
            required onReceiveProgress,
          }) async {
            await File(savePath)
                .writeAsBytes(List<int>.filled(128, 3), flush: true);
          },
    );
    addTearDown(manager.dispose);

    await manager.download(buildSermon(id: 's1'));
    await manager.download(
      buildSermon(id: 's2', audioUrl: 'http://localhost/audio/s2.m4a'),
    );
    expect(manager.currentStats.count, 2);
    expect(manager.currentStats.totalBytes, 256);

    await manager.clearAll();
    expect(manager.currentStats.count, 0);
    expect(manager.currentStats.totalBytes, 0);
  });
}

bool _canRead(File file) {
  try {
    file.readAsBytesSync();
    return true;
  } on FileSystemException {
    return false;
  }
}
