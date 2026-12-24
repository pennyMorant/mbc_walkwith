import 'dart:async';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermon_audio_cache_manager.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';

/// The offline audio folder and its index are written by downloads that
/// finish, removals and clearing everything. Those writes take turns, and a
/// download cancelled before it ends is never kept.
void main() {
  late Directory tempDir;
  late LocalAppErrorReporter reporter;

  setUp(() async {
    tempDir = await Directory.systemTemp.createTemp('sermon_audio_writes_');
    reporter = LocalAppErrorReporter(logToConsole: false);
  });

  tearDown(() async {
    if (await tempDir.exists()) {
      await tempDir.delete(recursive: true);
    }
  });

  SermonAudioCacheManager managerWith(SermonAudioDownloader? downloader) {
    final manager = SermonAudioCacheManager(
      rootDirectory: tempDir,
      errorReporter: reporter,
      downloader: downloader,
    );
    addTearDown(manager.dispose);
    return manager;
  }

  /// Entries a fresh manager reads from the index on disk.
  Future<int> entriesAfterRestart() async {
    final reloaded = managerWith(null);
    await reloaded.ensureInitialized();
    return reloaded.currentStats.count;
  }

  /// Audio files in the cache folder, without the index.
  List<String> audioFiles() {
    return Directory('${tempDir.path}/sermon_audio')
        .listSync()
        .whereType<File>()
        .map((file) => file.uri.pathSegments.last)
        .where((name) => !name.startsWith('index.json'))
        .toList();
  }

  test('downloads that finish together are all kept and none is '
      'reported', () async {
    for (var round = 0; round < 5; round += 1) {
      final waiting = <String>{};
      final allWaiting = Completer<void>();
      final gate = Completer<void>();
      final manager = managerWith((
        url,
        savePath, {
        required cancelToken,
        required onReceiveProgress,
      }) async {
        await File(savePath).writeAsBytes(List.filled(64, 1), flush: true);
        waiting.add(url);
        if (waiting.length == 2) allWaiting.complete();
        await gate.future;
      });

      final downloads = [
        manager.download(_sermon('a$round')),
        manager.download(_sermon('b$round')),
      ];
      await allWaiting.future;
      gate.complete();
      await Future.wait(downloads);

      expect(reporter.recentReports, isEmpty, reason: 'round $round');
      expect(manager.currentStats.count, 2 * (round + 1));
      expect(await entriesAfterRestart(), 2 * (round + 1));
    }
  });

  test('clearing every download while one is installed keeps nothing and '
      'that download ends cancelled', () async {
    final cleared = Completer<void>();
    late final SermonAudioCacheManager manager;
    manager = managerWith((
      url,
      savePath, {
      required cancelToken,
      required onReceiveProgress,
    }) async {
      await File(savePath).writeAsBytes(List.filled(64, 1), flush: true);
      // The member clears every download as this one is being installed.
      Timer.run(() => cleared.complete(manager.clearAll()));
    });
    final sermon = _sermon('clear');

    await expectLater(
      manager.download(sermon),
      throwsA(predicate(isSermonAudioDownloadCancelled)),
    );
    await cleared.future;

    expect(manager.currentStats.count, 0);
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
    expect(audioFiles(), isEmpty);
    expect(reporter.recentReports, isEmpty);
    expect(await entriesAfterRestart(), 0);
  });

  test('a download cancelled as its last bytes arrive is not kept', () async {
    final sermon = _sermon('late-cancel');
    late final SermonAudioCacheManager manager;
    manager = managerWith((
      url,
      savePath, {
      required cancelToken,
      required onReceiveProgress,
    }) async {
      await File(savePath).writeAsBytes(List.filled(64, 1), flush: true);
      onReceiveProgress(64, 64);
      // The member taps cancel at 99%, as the download hands over the file.
      Timer.run(() => manager.cancelDownload(sermon.id));
    });

    await expectLater(
      manager.download(sermon),
      throwsA(predicate(isSermonAudioDownloadCancelled)),
    );

    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
    expect(manager.currentStats.count, 0);
    expect(audioFiles(), isEmpty);
    expect(reporter.recentReports, isEmpty);
    expect(await entriesAfterRestart(), 0);
  });

  test('a download cancelled while its file is installed never shows as '
      'downloaded', () async {
    final sermon = _sermon('install-cancel');
    final manager = managerWith((
      url,
      savePath, {
      required cancelToken,
      required onReceiveProgress,
    }) async {
      await File(savePath).writeAsBytes(List.filled(64, 1), flush: true);
    });
    await manager.ensureInitialized();
    final shown = <SermonAudioDownloadStatus>[];
    File? playable;
    var cancelled = false;
    // The member taps cancel once the install has added the sermon to the
    // index and is saving it.
    final watcher = Timer.periodic(Duration.zero, (_) {
      if (cancelled || manager.currentStats.count == 0) return;
      cancelled = true;
      manager.cancelDownload(sermon.id);
      shown.add(
        manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      );
      unawaited(
        manager
            .resolveLocalFile(sermon.id, expectedUrl: sermon.audioUrl)
            .then((file) => playable = file),
      );
    });
    addTearDown(watcher.cancel);

    await expectLater(
      manager.download(sermon),
      throwsA(predicate(isSermonAudioDownloadCancelled)),
    );
    await pumpEventQueue();

    expect(cancelled, isTrue, reason: 'the cancel landed during the install');
    expect(shown, [SermonAudioDownloadStatus.notDownloaded]);
    expect(playable, isNull);
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
    expect(manager.currentStats.count, 0);
    expect(audioFiles(), isEmpty);
    expect(await entriesAfterRestart(), 0);
  });
}

Sermon _sermon(String id) {
  return Sermon(
    id: id,
    title: 'Sermon $id',
    speaker: 'Pastor',
    date: '2026-12-20',
    series: 'Grace',
    summary: 'Summary',
    primaryReference: 'Rom 8:28',
    duration: const Duration(minutes: 40),
    outline: const [],
    references: const [],
    audioUrl: 'http://localhost/audio/$id.mp3',
  );
}
