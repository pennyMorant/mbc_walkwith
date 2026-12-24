import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_actions.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermon_audio_cache_manager.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';

import 'sermon_player_test_support.dart';

void main() {
  late _ScriptedAudioCache cache;
  late LocalAppErrorReporter reporter;
  late SermonOfflineAudioActions actions;

  setUp(() {
    cache = _ScriptedAudioCache();
    reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        sermonAudioCacheManagerProvider.overrideWithValue(cache),
        appErrorReporterProvider.overrideWithValue(reporter),
      ],
    );
    actions = container.read(sermonOfflineAudioActionsProvider);
  });

  test('a finished download is downloaded', () async {
    expect(
      await actions.download(playerTestSermon),
      SermonOfflineDownloadResult.downloaded,
    );
    expect(cache.downloaded, [playerTestSermon.id]);
  });

  test('a download the member cancels is neither a failure nor '
      'reported', () async {
    cache.hold = Completer<File>();
    final result = actions.download(playerTestSermon);

    actions.cancelDownload(playerTestSermon.id);

    expect(await result, SermonOfflineDownloadResult.cancelled);
    expect(reporter.recentReports, isEmpty);
  });

  test('a download the network fails is a failure, not reported', () async {
    cache.downloadError = DioException.connectionError(
      requestOptions: RequestOptions(path: 'sermon.mp3'),
      reason: 'offline',
    );

    expect(
      await actions.download(playerTestSermon),
      SermonOfflineDownloadResult.failed,
    );
    // The network is expected.
    expect(reporter.recentReports, isEmpty);
  });

  group('with the cache on the device', () {
    late Directory root;

    setUp(() async {
      root = await Directory.systemTemp.createTemp('sermon_offline_actions_');
    });

    tearDown(() async {
      if (await root.exists()) {
        await root.delete(recursive: true);
      }
    });

    /// Actions over a real cache in [root] whose fetches write the audio.
    Future<SermonOfflineAudioActions> onDevice() async {
      final manager = SermonAudioCacheManager(
        rootDirectory: root,
        errorReporter: reporter,
        downloader:
            (
              url,
              savePath, {
              required cancelToken,
              required onReceiveProgress,
            }) async {
              await File(savePath).writeAsBytes(List.filled(64, 1));
            },
      );
      addTearDown(manager.dispose);
      await manager.ensureInitialized();
      return SermonOfflineAudioActions(cache: manager, errorReporter: reporter);
    }

    test('a sermon without audio fails and is reported once', () async {
      final actions = await onDevice();
      const sermon = Sermon(
        id: 'sermon-without-audio',
        title: 'Synthetic sermon',
        speaker: 'Pastor',
        date: '2026-06-07',
        series: 'Sunday',
        primaryReference: 'John 15:5',
        duration: Duration(minutes: 30),
        summary: 'Synthetic summary.',
        outline: [],
        references: [],
      );

      expect(
        await actions.download(sermon),
        SermonOfflineDownloadResult.failed,
      );
      expect(reporter.recentReports, hasLength(1));
      expect(reporter.recentReports.single.context, 'downloading sermon audio');
      expect(reporter.recentReports.single.errorType, 'StateError');
    });

    test('a storage failure the cache reported is reported once', () async {
      final actions = await onDevice();
      // The cache folder is gone and a file is in its place.
      final folder = Directory('${root.path}/sermon_audio');
      await folder.delete(recursive: true);
      File(folder.path).writeAsStringSync('x');

      expect(
        await actions.download(playerTestSermon),
        SermonOfflineDownloadResult.failed,
      );
      expect(reporter.recentReports.map((report) => report.context), [
        'downloading sermon audio',
      ]);
    });
  });

  test('offline audio that cannot be removed is reported', () async {
    cache.deleteError = const FileSystemException('index.json is read-only');

    expect(await actions.delete(playerTestSermon.id), isFalse);
    expect(reporter.recentReports.map((report) => report.context), [
      'removing offline sermon audio',
    ]);
  });

  test('offline audio that cannot be cleared is reported', () async {
    cache.clearError = const FileSystemException('sermon_audio is read-only');

    expect(await actions.clearAll(), isFalse);
    expect(reporter.recentReports.map((report) => report.context), [
      'clearing offline sermon audio',
    ]);

    cache.clearError = null;
    expect(await actions.clearAll(), isTrue);
    expect(cache.clearCount, 1);
  });
}

/// Answers as the cache manager does, from what each test sets.
class _ScriptedAudioCache implements SermonAudioCacheManager {
  final downloaded = <String>[];
  Completer<File>? hold;
  Object? downloadError;
  Object? deleteError;
  Object? clearError;
  var clearCount = 0;

  @override
  Future<File> download(Sermon sermon) async {
    final error = downloadError;
    if (error != null) {
      throw error;
    }
    final pending = hold;
    if (pending != null) {
      return pending.future;
    }
    downloaded.add(sermon.id);
    return File('/offline/${sermon.id}.mp3');
  }

  @override
  void cancelDownload(String sermonId) {
    hold?.completeError(
      DioException.requestCancelled(
        requestOptions: RequestOptions(path: 'sermon.mp3'),
        reason: 'Cancelled by user',
      ),
    );
  }

  @override
  Future<void> delete(String sermonId) async {
    final error = deleteError;
    if (error != null) {
      throw error;
    }
  }

  @override
  Future<void> clearAll() async {
    final error = clearError;
    if (error != null) {
      throw error;
    }
    clearCount += 1;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
