import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_actions.dart';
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

  /// What a full disk does to saving the index: its temporary file cannot
  /// be written.
  void blockIndexSaves() {
    Directory('${tempDir.path}/sermon_audio/index.json.tmp')
        .createSync(recursive: true);
  }

  Future<void> writeAudio(
    String url,
    String savePath, {
    required CancelToken cancelToken,
    required void Function(int received, int total) onReceiveProgress,
  }) async {
    await File(savePath).writeAsBytes(List.filled(64, 1), flush: true);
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

  /// A transfer that runs until the member cancels it, then a second one
  /// that finishes.
  SermonAudioDownloader cancelledThenFinished(
    Completer<void> firstEnds,
    void Function() onCall,
  ) {
    var calls = 0;
    return (
      url,
      savePath, {
      required cancelToken,
      required onReceiveProgress,
    }) async {
      onCall();
      if (++calls == 1) {
        await firstEnds.future;
        throw DioException.requestCancelled(
          requestOptions: RequestOptions(path: url),
          reason: 'Cancelled by user',
        );
      }
      await File(savePath).writeAsBytes(List.filled(64, 1), flush: true);
    };
  }

  test(
    'a download tapped again while a cancelled one ends starts again',
    () async {
      final sermon = _sermon('tap-again');
      final firstEnds = Completer<void>();
      var transfers = 0;
      final manager = managerWith(
        cancelledThenFinished(firstEnds, () => transfers++),
      );
      await manager.ensureInitialized();

      final first = manager.download(sermon);
      await pumpEventQueue();
      manager.cancelDownload(sermon.id);
      final again = manager.download(sermon);
      await pumpEventQueue();
      // The tap shows at once, before the cancelled download has ended.
      expect(
        manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
        SermonAudioDownloadStatus.downloading,
      );
      firstEnds.complete();

      await expectLater(
        first,
        throwsA(predicate(isSermonAudioDownloadCancelled)),
      );
      expect((await again).existsSync(), isTrue);
      expect(transfers, 2);
      expect(
        manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).isDownloaded,
        isTrue,
      );
      expect(await entriesAfterRestart(), 1);
      expect(reporter.recentReports, isEmpty);
    },
  );

  test('a download tapped again and cancelled before the cancelled one ends '
      'never starts', () async {
    final sermon = _sermon('tap-again-cancel');
    final firstEnds = Completer<void>();
    var transfers = 0;
    final manager = managerWith(
      cancelledThenFinished(firstEnds, () => transfers++),
    );
    await manager.ensureInitialized();

    final first = manager.download(sermon);
    await pumpEventQueue();
    manager.cancelDownload(sermon.id);
    final again = manager.download(sermon);
    await pumpEventQueue();
    manager.cancelDownload(sermon.id);
    firstEnds.complete();

    await expectLater(
      first,
      throwsA(predicate(isSermonAudioDownloadCancelled)),
    );
    await expectLater(
      again,
      throwsA(predicate(isSermonAudioDownloadCancelled)),
    );
    expect(transfers, 1);
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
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

  test('a download whose index cannot be saved keeps nothing and is '
      'reported once', () async {
    final sermon = _sermon('save-fails');
    final manager = managerWith(writeAudio);
    final actions = SermonOfflineAudioActions(
      cache: manager,
      errorReporter: reporter,
    );
    await manager.ensureInitialized();
    blockIndexSaves();

    expect(await actions.download(sermon), SermonOfflineDownloadResult.failed);

    // It shows as not downloaded and offers the download again.
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.failed,
    );
    expect(manager.currentStats.count, 0);
    expect(audioFiles(), isEmpty);
    expect(
      await manager.resolveLocalFile(sermon.id, expectedUrl: sermon.audioUrl),
      isNull,
    );
    expect(reporter.recentReports.map((report) => report.context), [
      'downloading sermon audio',
    ]);
  });

  test('a download cancelled while its index save fails ends cancelled and '
      'keeps nothing', () async {
    final sermon = _sermon('save-fails-cancel');
    final manager = managerWith(writeAudio);
    final actions = SermonOfflineAudioActions(
      cache: manager,
      errorReporter: reporter,
    );
    await manager.ensureInitialized();
    blockIndexSaves();
    final shown = <SermonAudioDownloadStatus>[];
    var cancelled = false;
    // The member taps cancel once the install has added the sermon to the
    // index and is saving it.
    final watcher = Timer.periodic(Duration.zero, (_) {
      if (cancelled || manager.currentStats.count == 0) return;
      cancelled = true;
      actions.cancelDownload(sermon.id);
      shown.add(
        manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      );
    });
    addTearDown(watcher.cancel);

    expect(
      await actions.download(sermon),
      SermonOfflineDownloadResult.cancelled,
    );

    expect(cancelled, isTrue, reason: 'the cancel landed during the install');
    expect(shown, [SermonAudioDownloadStatus.notDownloaded]);
    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
    expect(manager.currentStats.count, 0);
    expect(audioFiles(), isEmpty);
    expect(
      await manager.resolveLocalFile(sermon.id, expectedUrl: sermon.audioUrl),
      isNull,
    );
    // The storage failure is still reported, once.
    expect(reporter.recentReports.map((report) => report.context), [
      'downloading sermon audio',
    ]);
  });

  test('an entry whose file is gone streams and is reported once when the '
      'index cannot be saved', () async {
    final sermon = _sermon('gone');
    final manager = managerWith(writeAudio);
    final actions = SermonOfflineAudioActions(
      cache: manager,
      errorReporter: reporter,
    );
    await manager.download(sermon);
    File(manager.stateFor(sermon.id).filePath!).deleteSync();
    blockIndexSaves();

    for (var play = 0; play < 3; play += 1) {
      expect(
        await manager.resolveLocalFile(sermon.id, expectedUrl: sermon.audioUrl),
        isNull,
      );
    }

    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.notDownloaded,
    );
    expect(reporter.recentReports.map((report) => report.context), [
      'dropping missing sermon audio',
    ]);

    // Once the device has room again, downloading it works.
    Directory('${tempDir.path}/sermon_audio/index.json.tmp').deleteSync();
    expect(
      await actions.download(sermon),
      SermonOfflineDownloadResult.downloaded,
    );
    expect(reporter.recentReports, hasLength(1));
  });

  test('a cache folder a download cannot create again is reported', () async {
    final sermon = _sermon('no-folder');
    final manager = managerWith(writeAudio);
    await manager.ensureInitialized();
    // The folder is gone and a file is in its place.
    final folder = Directory('${tempDir.path}/sermon_audio');
    await folder.delete(recursive: true);
    File(folder.path).writeAsStringSync('x');

    await expectLater(
      manager.download(sermon),
      throwsA(isA<FileSystemException>()),
    );

    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.failed,
    );
    expect(reporter.recentReports.map((report) => report.context), [
      'downloading sermon audio',
    ]);
  });

  test('a download that finds the audio on the device forgets an earlier '
      'failure', () async {
    Object? failure;
    final manager = managerWith((
      url,
      savePath, {
      required cancelToken,
      required onReceiveProgress,
    }) async {
      if (failure case final error?) throw error;
      await File(savePath).writeAsBytes(List.filled(64, 1), flush: true);
    });
    final sermon = _sermon('found');
    await manager.download(sermon);

    // A row with a newer audio URL fails to download it offline...
    final moved = _sermon('found', audioUrl: 'http://localhost/audio/v2.mp3');
    failure = DioException.connectionError(
      requestOptions: RequestOptions(path: moved.audioUrl!),
      reason: 'offline',
    );
    await expectLater(manager.download(moved), throwsA(isA<DioException>()));
    // ...and the downloaded audio is asked for again.
    await manager.download(sermon);

    expect(
      manager.stateFor(sermon.id, expectedUrl: sermon.audioUrl).status,
      SermonAudioDownloadStatus.downloaded,
    );
    expect(reporter.recentReports, isEmpty);
  });
}

Sermon _sermon(String id, {String? audioUrl}) {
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
    audioUrl: audioUrl ?? 'http://localhost/audio/$id.mp3',
  );
}
