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
