import '../../domain/sermon.dart';
import 'sermon_json_reader.dart';

const _sermonStatuses = {
  'draft',
  'processing',
  'needs_review',
  'published',
  'archived',
  'failed',
};
const _sermonAudioStatuses = {'missing', 'ready', 'failed'};
const _contentLocales = {'en', 'es', 'zh-Hans', 'zh-Hant'};

class SermonDto {
  const SermonDto({
    required this.id,
    required this.title,
    required this.speaker,
    required this.date,
    required this.series,
    required this.topics,
    required this.primaryReference,
    required this.durationSeconds,
    required this.summary,
    required this.outline,
    required this.references,
    this.transcript,
    this.audioUrl,
    this.thumbnailUrl,
  });

  final String id;
  final String title;
  final String speaker;
  final String date;
  final String series;
  final List<String> topics;
  final String primaryReference;
  final int durationSeconds;
  final String summary;
  final List<SermonOutlineItemDto> outline;
  final List<SermonReferenceDto> references;
  final SermonTranscriptDto? transcript;
  final String? audioUrl;
  final String? thumbnailUrl;

  factory SermonDto.fromJson(Map<String, Object?> json, {String? apiBaseUrl}) {
    _validatePublicSermonMetadata(json);
    return SermonDto(
      id: readSermonString(json, 'id', allowEmpty: false),
      title: readSermonString(json, 'title'),
      speaker: readSermonString(json, 'speaker'),
      date: readSermonDate(json, 'sermonDate'),
      series: readSermonNullableString(json, 'series') ?? '',
      topics: _stringListFromJson(json['topics']),
      primaryReference:
          readSermonNullableString(json, 'primaryReference') ?? '',
      durationSeconds: readSermonNonNegativeInt(json, 'durationSeconds'),
      summary: readSermonNullableString(json, 'summary') ?? '',
      outline: readSermonObjectList(
        json,
        'outline',
      ).map(SermonOutlineItemDto.fromJson).toList(),
      references: readSermonObjectList(
        json,
        'references',
      ).map(SermonReferenceDto.fromJson).toList(),
      transcript: SermonTranscriptDto.fromJsonOrNull(json['transcript']),
      audioUrl: _audioUrlFromJson(
        _readAudio(json['audio']),
        apiBaseUrl: apiBaseUrl,
      ),
      thumbnailUrl: sermonAbsoluteUrl(
        json['thumbnailUrl'],
        apiBaseUrl: apiBaseUrl,
      ),
    );
  }

  Sermon toDomain() {
    return Sermon(
      id: id,
      title: title,
      speaker: speaker,
      date: date,
      series: series,
      topics: List.unmodifiable(topics),
      primaryReference: primaryReference,
      duration: Duration(seconds: durationSeconds),
      summary: summary,
      outline: outline.map((item) => item.toDomain()).toList(),
      references: references.map((reference) => reference.toDomain()).toList(),
      transcript: transcript?.toDomain(),
      audioUrl: audioUrl,
      thumbnailUrl: thumbnailUrl,
    );
  }
}

List<String> _stringListFromJson(Object? value) {
  if (value is! List<Object?> ||
      value.length > 12 ||
      value.any(
        (item) =>
            item is! String || item.trim().isEmpty || item.trim().length > 80,
      )) {
    throw const FormatException('Sermon topics are malformed.');
  }
  final topics = value.cast<String>();
  final normalized = topics.map((topic) => topic.toLowerCase()).toSet();
  if (normalized.length != topics.length) {
    throw const FormatException('Sermon topics must be unique.');
  }
  return topics;
}

class SermonTranscriptDto {
  const SermonTranscriptDto({required this.text, this.source, this.updatedAt});

  final String text;
  final String? source;
  final String? updatedAt;

  static SermonTranscriptDto? fromJsonOrNull(Object? value) {
    if (value == null) return null;
    if (value is! Map<String, Object?>) {
      throw const FormatException('Sermon transcript must be an object.');
    }
    final text = readSermonString(value, 'text');
    if (text.trim().isEmpty) {
      return null;
    }
    return SermonTranscriptDto(
      text: text,
      source: readSermonNullableString(value, 'source'),
      updatedAt: readSermonNullableString(value, 'updatedAt'),
    );
  }

  SermonTranscript toDomain() {
    return SermonTranscript(text: text, source: source, updatedAt: updatedAt);
  }
}

class SermonOutlineItemDto {
  const SermonOutlineItemDto({
    required this.title,
    required this.startSeconds,
    required this.summary,
  });

  final String title;
  final int startSeconds;
  final String summary;

  factory SermonOutlineItemDto.fromJson(Map<String, Object?> json) {
    return SermonOutlineItemDto(
      title: readSermonString(json, 'title', allowEmpty: false),
      startSeconds: readSermonNonNegativeInt(json, 'startSeconds'),
      summary: readSermonString(json, 'summary'),
    );
  }

  SermonOutlineItem toDomain() {
    return SermonOutlineItem(
      title: title,
      startTime: Duration(seconds: startSeconds),
      summary: summary,
    );
  }
}

class SermonReferenceDto {
  const SermonReferenceDto({
    required this.reference,
    required this.verseId,
    required this.note,
    this.startSeconds,
  });

  final String reference;
  final String verseId;
  final String note;
  final int? startSeconds;

  factory SermonReferenceDto.fromJson(Map<String, Object?> json) {
    return SermonReferenceDto(
      reference: readSermonString(json, 'reference', allowEmpty: false),
      verseId: readSermonString(json, 'verseId', allowEmpty: false),
      note: readSermonString(json, 'note'),
      startSeconds: readSermonNullableNonNegativeInt(json, 'startSeconds'),
    );
  }

  SermonReference toDomain() {
    return SermonReference(reference: reference, verseId: verseId, note: note);
  }
}

String? _audioUrlFromJson(Map<String, Object?> value, {String? apiBaseUrl}) {
  if (value['status'] != 'ready') {
    return null;
  }
  final url = readSermonNullableString(value, 'url');
  return sermonAbsoluteUrl(url, apiBaseUrl: apiBaseUrl);
}

void _validatePublicSermonMetadata(Map<String, Object?> json) {
  readSermonEnum(json, 'sourceLocale', _contentLocales);
  readSermonEnum(json, 'status', _sermonStatuses);
  readSermonNullableString(json, 'publishedAt');
  readSermonNullableString(json, 'thumbnailUrl');
  final createdAt = readSermonDateTime(json, 'createdAt');
  final updatedAt = readSermonDateTime(json, 'updatedAt');
  if (updatedAt.isBefore(createdAt)) {
    throw const FormatException('Sermon updatedAt must not precede createdAt.');
  }
}

Map<String, Object?> _readAudio(Object? value) {
  if (value is! Map<String, Object?>) {
    throw const FormatException('Sermon audio must be an object.');
  }
  readSermonEnum(value, 'status', _sermonAudioStatuses);
  readSermonNullableString(value, 'url');
  readSermonNullableString(value, 'fileName');
  readSermonNullableString(value, 'mimeType');
  readSermonNonNegativeInt(value, 'sizeBytes');
  readSermonNullableString(value, 'uploadedAt');
  return value;
}
