import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermon_audio_cache_manager.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';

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

  test('a damaged index is reported and replaced by an empty one', () async {
    final cacheDir = Directory('${tempDir.path}/sermon_audio')..createSync();
    File('${cacheDir.path}/sermon-1.mp3').writeAsBytesSync(List.filled(64, 1));
    File('${cacheDir.path}/index.json').writeAsStringSync('[{"sermonId":');

    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
    );
    addTearDown(manager.dispose);
    await manager.ensureInitialized();

    expect(manager.currentStats.count, 0);
    expect(File('${cacheDir.path}/index.json').readAsStringSync(), '[]');
    expect(
      reporter.recentReports.single.context,
      'reading the sermon audio cache index',
    );
    expect(reporter.recentReports.single.errorType, 'FormatException');
  });

  test(
    'a cache folder that cannot be created is reported on each attempt',
    () async {
      // A file where the root directory should be makes every load fail.
      final blocked = File('${tempDir.path}/blocked')..writeAsStringSync('x');
      final manager = SermonAudioCacheManager(
        rootDirectory: Directory(blocked.path),
        errorReporter: reporter,
      );
      addTearDown(manager.dispose);

      await expectLater(
        manager.ensureInitialized(),
        throwsA(isA<FileSystemException>()),
      );
      await expectLater(
        manager.resolveLocalFile('sermon-1'),
        throwsA(isA<FileSystemException>()),
      );

      expect(reporter.recentReports.map((report) => report.context), [
        'loading the sermon audio cache',
        'loading the sermon audio cache',
      ]);
    },
  );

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

    // URL change invalidates cached resolution.
    final mismatched = await manager.resolveLocalFile(
      sermon.id,
      expectedUrl: 'http://localhost/audio/sermon-1-v2.mp3',
    );
    expect(mismatched, isNull);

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
