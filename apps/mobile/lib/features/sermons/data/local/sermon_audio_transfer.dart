import 'package:dio/dio.dart';

typedef SermonAudioDownloader = Future<void> Function(
  String url,
  String savePath, {
  required CancelToken cancelToken,
  required void Function(int received, int total) onReceiveProgress,
});

/// Whether a failed download is one the member cancelled
/// (`SermonAudioCacheManager.cancelDownload`) rather than a failure.
bool isSermonAudioDownloadCancelled(Object error) =>
    error is DioException && CancelToken.isCancel(error);

/// Whether a failed download failed in the transfer: the network, a cancel,
/// or a write to the device that Dio wrapped, which the cache reports
/// itself (`SermonAudioDownloads`).
bool isSermonAudioTransferFailure(Object error) => error is DioException;

/// Fetches one sermon audio URL into a local file: through the injected
/// [SermonAudioDownloader] when there is one, otherwise through Dio.
class SermonAudioTransfer {
  SermonAudioTransfer({required Dio dio, SermonAudioDownloader? downloader})
    : _dio = dio,
      _downloader = downloader;

  final Dio _dio;
  final SermonAudioDownloader? _downloader;

  Future<void> fetch(
    String url,
    String savePath, {
    required CancelToken cancelToken,
    required void Function(int received, int total) onReceiveProgress,
  }) async {
    if (_downloader != null) {
      await _downloader(
        url,
        savePath,
        cancelToken: cancelToken,
        onReceiveProgress: onReceiveProgress,
      );
    } else {
      await _dio.download(
        url,
        savePath,
        cancelToken: cancelToken,
        onReceiveProgress: onReceiveProgress,
        deleteOnError: true,
      );
    }
  }
}
