import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../data/local/sermon_audio_cache_manager.dart';
import '../domain/sermon.dart';

final sermonOfflineAudioActionsProvider = Provider<SermonOfflineAudioActions>(
  (ref) => SermonOfflineAudioActions(
    cache: ref.watch(sermonAudioCacheManagerProvider),
    errorReporter: ref.watch(appErrorReporterProvider),
  ),
);

enum SermonOfflineDownloadResult {
  /// The audio is on the device.
  downloaded,

  /// The member cancelled it; the sermon shows as not downloaded again.
  cancelled,

  /// The network or the device failed it.
  failed,
}

/// Downloading, cancelling and removing offline sermon audio, for the player
/// panel and the Mine settings page. Screens show the outcome; this decides
/// what counts as a failure and reports the ones that are not the network.
///
/// Every download failure that reaches it, except the network and a cancel,
/// is reported once. Failures before the transfer (a sermon without an
/// audio URL, a check of the file on the device) reach only this. The cache
/// reports what fails in device storage itself, also under a Dio error or
/// behind a cancel, which this cannot see, and through
/// `reportUnlessExpected` when it rethrows the error, so this skips it.
class SermonOfflineAudioActions {
  SermonOfflineAudioActions({
    required SermonAudioCacheManager cache,
    required AppErrorReporter errorReporter,
  }) : _cache = cache,
       _errorReporter = errorReporter;

  final SermonAudioCacheManager _cache;
  final AppErrorReporter _errorReporter;

  /// Saves [sermon]'s audio on the device.
  Future<SermonOfflineDownloadResult> download(Sermon sermon) async {
    try {
      await _cache.download(sermon);
      return SermonOfflineDownloadResult.downloaded;
    } catch (error, stack) {
      if (isSermonAudioDownloadCancelled(error)) {
        return SermonOfflineDownloadResult.cancelled;
      }
      if (!isSermonAudioTransferFailure(error)) {
        _errorReporter.reportUnlessExpected(
          error,
          stack,
          context: 'downloading sermon audio',
        );
      }
      return SermonOfflineDownloadResult.failed;
    }
  }

  /// Stops [sermonId]'s running download; [download] then ends cancelled.
  void cancelDownload(String sermonId) => _cache.cancelDownload(sermonId);

  /// Removes [sermonId]'s offline audio; false when it could not.
  Future<bool> delete(String sermonId) {
    return _deviceStorageWrite(
      () => _cache.delete(sermonId),
      context: 'removing offline sermon audio',
    );
  }

  /// Removes every offline sermon audio file; false when it could not.
  Future<bool> clearAll() {
    return _deviceStorageWrite(
      _cache.clearAll,
      context: 'clearing offline sermon audio',
    );
  }

  /// Runs a write that only touches device storage, so a failure is
  /// reported. The cache already reported a failed index load.
  Future<bool> _deviceStorageWrite(
    Future<void> Function() write, {
    required String context,
  }) async {
    try {
      await write();
      return true;
    } catch (error, stack) {
      _errorReporter.reportUnlessExpected(error, stack, context: context);
      return false;
    }
  }
}
