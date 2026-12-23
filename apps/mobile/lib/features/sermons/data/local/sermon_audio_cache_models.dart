enum SermonAudioDownloadStatus {
  notDownloaded,
  downloading,
  downloaded,
  failed,
}

class SermonAudioDownloadState {
  const SermonAudioDownloadState({
    required this.status,
    this.progress = 0,
    this.sizeBytes = 0,
    this.filePath,
    this.errorMessage,
  });

  const SermonAudioDownloadState.notDownloaded()
    : this(status: SermonAudioDownloadStatus.notDownloaded);

  const SermonAudioDownloadState.downloading(double progress)
    : this(status: SermonAudioDownloadStatus.downloading, progress: progress);

  const SermonAudioDownloadState.downloaded({
    required String filePath,
    required int sizeBytes,
  }) : this(
         status: SermonAudioDownloadStatus.downloaded,
         progress: 1,
         sizeBytes: sizeBytes,
         filePath: filePath,
       );

  const SermonAudioDownloadState.failed(String message)
    : this(status: SermonAudioDownloadStatus.failed, errorMessage: message);

  final SermonAudioDownloadStatus status;
  final double progress;
  final int sizeBytes;
  final String? filePath;
  final String? errorMessage;

  bool get isDownloaded => status == SermonAudioDownloadStatus.downloaded;
  bool get isDownloading => status == SermonAudioDownloadStatus.downloading;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonAudioDownloadState &&
            other.status == status &&
            other.progress == progress &&
            other.sizeBytes == sizeBytes &&
            other.filePath == filePath &&
            other.errorMessage == errorMessage;
  }

  @override
  int get hashCode =>
      Object.hash(status, progress, sizeBytes, filePath, errorMessage);
}

class SermonAudioCacheEntry {
  const SermonAudioCacheEntry({
    required this.sermonId,
    required this.audioUrl,
    required this.fileName,
    required this.sizeBytes,
    required this.downloadedAt,
  });

  factory SermonAudioCacheEntry.fromJson(Map<String, Object?> json) {
    return SermonAudioCacheEntry(
      sermonId: (json['sermonId'] ?? '').toString(),
      audioUrl: (json['audioUrl'] ?? '').toString(),
      fileName: (json['fileName'] ?? '').toString(),
      sizeBytes: (json['sizeBytes'] as num?)?.toInt() ?? 0,
      downloadedAt:
          DateTime.tryParse((json['downloadedAt'] ?? '').toString()) ??
          DateTime.fromMillisecondsSinceEpoch(0, isUtc: true),
    );
  }

  final String sermonId;
  final String audioUrl;
  final String fileName;
  final int sizeBytes;
  final DateTime downloadedAt;

  Map<String, Object?> toJson() => {
    'sermonId': sermonId,
    'audioUrl': audioUrl,
    'fileName': fileName,
    'sizeBytes': sizeBytes,
    'downloadedAt': downloadedAt.toUtc().toIso8601String(),
  };
}

class SermonAudioCacheStats {
  const SermonAudioCacheStats({required this.count, required this.totalBytes});

  static const empty = SermonAudioCacheStats(count: 0, totalBytes: 0);

  final int count;
  final int totalBytes;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonAudioCacheStats &&
            other.count == count &&
            other.totalBytes == totalBytes;
  }

  @override
  int get hashCode => Object.hash(count, totalBytes);
}
