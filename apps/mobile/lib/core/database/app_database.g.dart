// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'app_database.dart';

// ignore_for_file: type=lint
class $LocalSermonsTable extends LocalSermons
    with TableInfo<$LocalSermonsTable, LocalSermon> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $LocalSermonsTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _idMeta = const VerificationMeta('id');
  @override
  late final GeneratedColumn<String> id = GeneratedColumn<String>(
    'id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _titleMeta = const VerificationMeta('title');
  @override
  late final GeneratedColumn<String> title = GeneratedColumn<String>(
    'title',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _speakerMeta = const VerificationMeta(
    'speaker',
  );
  @override
  late final GeneratedColumn<String> speaker = GeneratedColumn<String>(
    'speaker',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _sermonDateMeta = const VerificationMeta(
    'sermonDate',
  );
  @override
  late final GeneratedColumn<DateTime> sermonDate = GeneratedColumn<DateTime>(
    'sermon_date',
    aliasedName,
    false,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _seriesMeta = const VerificationMeta('series');
  @override
  late final GeneratedColumn<String> series = GeneratedColumn<String>(
    'series',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _primaryReferenceMeta = const VerificationMeta(
    'primaryReference',
  );
  @override
  late final GeneratedColumn<String> primaryReference = GeneratedColumn<String>(
    'primary_reference',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _durationSecondsMeta = const VerificationMeta(
    'durationSeconds',
  );
  @override
  late final GeneratedColumn<int> durationSeconds = GeneratedColumn<int>(
    'duration_seconds',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _summaryMeta = const VerificationMeta(
    'summary',
  );
  @override
  late final GeneratedColumn<String> summary = GeneratedColumn<String>(
    'summary',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _transcriptTextMeta = const VerificationMeta(
    'transcriptText',
  );
  @override
  late final GeneratedColumn<String> transcriptText = GeneratedColumn<String>(
    'transcript_text',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _transcriptSourceMeta = const VerificationMeta(
    'transcriptSource',
  );
  @override
  late final GeneratedColumn<String> transcriptSource = GeneratedColumn<String>(
    'transcript_source',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _transcriptUpdatedAtMeta =
      const VerificationMeta('transcriptUpdatedAt');
  @override
  late final GeneratedColumn<String> transcriptUpdatedAt =
      GeneratedColumn<String>(
        'transcript_updated_at',
        aliasedName,
        true,
        type: DriftSqlType.string,
        requiredDuringInsert: false,
      );
  static const VerificationMeta _audioUrlMeta = const VerificationMeta(
    'audioUrl',
  );
  @override
  late final GeneratedColumn<String> audioUrl = GeneratedColumn<String>(
    'audio_url',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _audioUrlExpiresAtMeta = const VerificationMeta(
    'audioUrlExpiresAt',
  );
  @override
  late final GeneratedColumn<DateTime> audioUrlExpiresAt =
      GeneratedColumn<DateTime>(
        'audio_url_expires_at',
        aliasedName,
        true,
        type: DriftSqlType.dateTime,
        requiredDuringInsert: false,
      );
  static const VerificationMeta _thumbnailUrlMeta = const VerificationMeta(
    'thumbnailUrl',
  );
  @override
  late final GeneratedColumn<String> thumbnailUrl = GeneratedColumn<String>(
    'thumbnail_url',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _updatedAtMeta = const VerificationMeta(
    'updatedAt',
  );
  @override
  late final GeneratedColumn<DateTime> updatedAt = GeneratedColumn<DateTime>(
    'updated_at',
    aliasedName,
    false,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [
    id,
    title,
    speaker,
    sermonDate,
    series,
    primaryReference,
    durationSeconds,
    summary,
    transcriptText,
    transcriptSource,
    transcriptUpdatedAt,
    audioUrl,
    audioUrlExpiresAt,
    thumbnailUrl,
    updatedAt,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'local_sermons';
  @override
  VerificationContext validateIntegrity(
    Insertable<LocalSermon> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('id')) {
      context.handle(_idMeta, id.isAcceptableOrUnknown(data['id']!, _idMeta));
    } else if (isInserting) {
      context.missing(_idMeta);
    }
    if (data.containsKey('title')) {
      context.handle(
        _titleMeta,
        title.isAcceptableOrUnknown(data['title']!, _titleMeta),
      );
    } else if (isInserting) {
      context.missing(_titleMeta);
    }
    if (data.containsKey('speaker')) {
      context.handle(
        _speakerMeta,
        speaker.isAcceptableOrUnknown(data['speaker']!, _speakerMeta),
      );
    } else if (isInserting) {
      context.missing(_speakerMeta);
    }
    if (data.containsKey('sermon_date')) {
      context.handle(
        _sermonDateMeta,
        sermonDate.isAcceptableOrUnknown(data['sermon_date']!, _sermonDateMeta),
      );
    } else if (isInserting) {
      context.missing(_sermonDateMeta);
    }
    if (data.containsKey('series')) {
      context.handle(
        _seriesMeta,
        series.isAcceptableOrUnknown(data['series']!, _seriesMeta),
      );
    }
    if (data.containsKey('primary_reference')) {
      context.handle(
        _primaryReferenceMeta,
        primaryReference.isAcceptableOrUnknown(
          data['primary_reference']!,
          _primaryReferenceMeta,
        ),
      );
    }
    if (data.containsKey('duration_seconds')) {
      context.handle(
        _durationSecondsMeta,
        durationSeconds.isAcceptableOrUnknown(
          data['duration_seconds']!,
          _durationSecondsMeta,
        ),
      );
    } else if (isInserting) {
      context.missing(_durationSecondsMeta);
    }
    if (data.containsKey('summary')) {
      context.handle(
        _summaryMeta,
        summary.isAcceptableOrUnknown(data['summary']!, _summaryMeta),
      );
    }
    if (data.containsKey('transcript_text')) {
      context.handle(
        _transcriptTextMeta,
        transcriptText.isAcceptableOrUnknown(
          data['transcript_text']!,
          _transcriptTextMeta,
        ),
      );
    }
    if (data.containsKey('transcript_source')) {
      context.handle(
        _transcriptSourceMeta,
        transcriptSource.isAcceptableOrUnknown(
          data['transcript_source']!,
          _transcriptSourceMeta,
        ),
      );
    }
    if (data.containsKey('transcript_updated_at')) {
      context.handle(
        _transcriptUpdatedAtMeta,
        transcriptUpdatedAt.isAcceptableOrUnknown(
          data['transcript_updated_at']!,
          _transcriptUpdatedAtMeta,
        ),
      );
    }
    if (data.containsKey('audio_url')) {
      context.handle(
        _audioUrlMeta,
        audioUrl.isAcceptableOrUnknown(data['audio_url']!, _audioUrlMeta),
      );
    }
    if (data.containsKey('audio_url_expires_at')) {
      context.handle(
        _audioUrlExpiresAtMeta,
        audioUrlExpiresAt.isAcceptableOrUnknown(
          data['audio_url_expires_at']!,
          _audioUrlExpiresAtMeta,
        ),
      );
    }
    if (data.containsKey('thumbnail_url')) {
      context.handle(
        _thumbnailUrlMeta,
        thumbnailUrl.isAcceptableOrUnknown(
          data['thumbnail_url']!,
          _thumbnailUrlMeta,
        ),
      );
    }
    if (data.containsKey('updated_at')) {
      context.handle(
        _updatedAtMeta,
        updatedAt.isAcceptableOrUnknown(data['updated_at']!, _updatedAtMeta),
      );
    } else if (isInserting) {
      context.missing(_updatedAtMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {id};
  @override
  LocalSermon map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return LocalSermon(
      id: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}id'],
      )!,
      title: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}title'],
      )!,
      speaker: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}speaker'],
      )!,
      sermonDate: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}sermon_date'],
      )!,
      series: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}series'],
      ),
      primaryReference: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}primary_reference'],
      ),
      durationSeconds: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}duration_seconds'],
      )!,
      summary: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}summary'],
      ),
      transcriptText: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}transcript_text'],
      ),
      transcriptSource: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}transcript_source'],
      ),
      transcriptUpdatedAt: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}transcript_updated_at'],
      ),
      audioUrl: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}audio_url'],
      ),
      audioUrlExpiresAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}audio_url_expires_at'],
      ),
      thumbnailUrl: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}thumbnail_url'],
      ),
      updatedAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}updated_at'],
      )!,
    );
  }

  @override
  $LocalSermonsTable createAlias(String alias) {
    return $LocalSermonsTable(attachedDatabase, alias);
  }
}

class LocalSermon extends DataClass implements Insertable<LocalSermon> {
  final String id;
  final String title;
  final String speaker;
  final DateTime sermonDate;
  final String? series;
  final String? primaryReference;
  final int durationSeconds;
  final String? summary;
  final String? transcriptText;
  final String? transcriptSource;
  final String? transcriptUpdatedAt;
  final String? audioUrl;
  final DateTime? audioUrlExpiresAt;
  final String? thumbnailUrl;
  final DateTime updatedAt;
  const LocalSermon({
    required this.id,
    required this.title,
    required this.speaker,
    required this.sermonDate,
    this.series,
    this.primaryReference,
    required this.durationSeconds,
    this.summary,
    this.transcriptText,
    this.transcriptSource,
    this.transcriptUpdatedAt,
    this.audioUrl,
    this.audioUrlExpiresAt,
    this.thumbnailUrl,
    required this.updatedAt,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['id'] = Variable<String>(id);
    map['title'] = Variable<String>(title);
    map['speaker'] = Variable<String>(speaker);
    map['sermon_date'] = Variable<DateTime>(sermonDate);
    if (!nullToAbsent || series != null) {
      map['series'] = Variable<String>(series);
    }
    if (!nullToAbsent || primaryReference != null) {
      map['primary_reference'] = Variable<String>(primaryReference);
    }
    map['duration_seconds'] = Variable<int>(durationSeconds);
    if (!nullToAbsent || summary != null) {
      map['summary'] = Variable<String>(summary);
    }
    if (!nullToAbsent || transcriptText != null) {
      map['transcript_text'] = Variable<String>(transcriptText);
    }
    if (!nullToAbsent || transcriptSource != null) {
      map['transcript_source'] = Variable<String>(transcriptSource);
    }
    if (!nullToAbsent || transcriptUpdatedAt != null) {
      map['transcript_updated_at'] = Variable<String>(transcriptUpdatedAt);
    }
    if (!nullToAbsent || audioUrl != null) {
      map['audio_url'] = Variable<String>(audioUrl);
    }
    if (!nullToAbsent || audioUrlExpiresAt != null) {
      map['audio_url_expires_at'] = Variable<DateTime>(audioUrlExpiresAt);
    }
    if (!nullToAbsent || thumbnailUrl != null) {
      map['thumbnail_url'] = Variable<String>(thumbnailUrl);
    }
    map['updated_at'] = Variable<DateTime>(updatedAt);
    return map;
  }

  LocalSermonsCompanion toCompanion(bool nullToAbsent) {
    return LocalSermonsCompanion(
      id: Value(id),
      title: Value(title),
      speaker: Value(speaker),
      sermonDate: Value(sermonDate),
      series: series == null && nullToAbsent
          ? const Value.absent()
          : Value(series),
      primaryReference: primaryReference == null && nullToAbsent
          ? const Value.absent()
          : Value(primaryReference),
      durationSeconds: Value(durationSeconds),
      summary: summary == null && nullToAbsent
          ? const Value.absent()
          : Value(summary),
      transcriptText: transcriptText == null && nullToAbsent
          ? const Value.absent()
          : Value(transcriptText),
      transcriptSource: transcriptSource == null && nullToAbsent
          ? const Value.absent()
          : Value(transcriptSource),
      transcriptUpdatedAt: transcriptUpdatedAt == null && nullToAbsent
          ? const Value.absent()
          : Value(transcriptUpdatedAt),
      audioUrl: audioUrl == null && nullToAbsent
          ? const Value.absent()
          : Value(audioUrl),
      audioUrlExpiresAt: audioUrlExpiresAt == null && nullToAbsent
          ? const Value.absent()
          : Value(audioUrlExpiresAt),
      thumbnailUrl: thumbnailUrl == null && nullToAbsent
          ? const Value.absent()
          : Value(thumbnailUrl),
      updatedAt: Value(updatedAt),
    );
  }

  factory LocalSermon.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return LocalSermon(
      id: serializer.fromJson<String>(json['id']),
      title: serializer.fromJson<String>(json['title']),
      speaker: serializer.fromJson<String>(json['speaker']),
      sermonDate: serializer.fromJson<DateTime>(json['sermonDate']),
      series: serializer.fromJson<String?>(json['series']),
      primaryReference: serializer.fromJson<String?>(json['primaryReference']),
      durationSeconds: serializer.fromJson<int>(json['durationSeconds']),
      summary: serializer.fromJson<String?>(json['summary']),
      transcriptText: serializer.fromJson<String?>(json['transcriptText']),
      transcriptSource: serializer.fromJson<String?>(json['transcriptSource']),
      transcriptUpdatedAt: serializer.fromJson<String?>(
        json['transcriptUpdatedAt'],
      ),
      audioUrl: serializer.fromJson<String?>(json['audioUrl']),
      audioUrlExpiresAt: serializer.fromJson<DateTime?>(
        json['audioUrlExpiresAt'],
      ),
      thumbnailUrl: serializer.fromJson<String?>(json['thumbnailUrl']),
      updatedAt: serializer.fromJson<DateTime>(json['updatedAt']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'id': serializer.toJson<String>(id),
      'title': serializer.toJson<String>(title),
      'speaker': serializer.toJson<String>(speaker),
      'sermonDate': serializer.toJson<DateTime>(sermonDate),
      'series': serializer.toJson<String?>(series),
      'primaryReference': serializer.toJson<String?>(primaryReference),
      'durationSeconds': serializer.toJson<int>(durationSeconds),
      'summary': serializer.toJson<String?>(summary),
      'transcriptText': serializer.toJson<String?>(transcriptText),
      'transcriptSource': serializer.toJson<String?>(transcriptSource),
      'transcriptUpdatedAt': serializer.toJson<String?>(transcriptUpdatedAt),
      'audioUrl': serializer.toJson<String?>(audioUrl),
      'audioUrlExpiresAt': serializer.toJson<DateTime?>(audioUrlExpiresAt),
      'thumbnailUrl': serializer.toJson<String?>(thumbnailUrl),
      'updatedAt': serializer.toJson<DateTime>(updatedAt),
    };
  }

  LocalSermon copyWith({
    String? id,
    String? title,
    String? speaker,
    DateTime? sermonDate,
    Value<String?> series = const Value.absent(),
    Value<String?> primaryReference = const Value.absent(),
    int? durationSeconds,
    Value<String?> summary = const Value.absent(),
    Value<String?> transcriptText = const Value.absent(),
    Value<String?> transcriptSource = const Value.absent(),
    Value<String?> transcriptUpdatedAt = const Value.absent(),
    Value<String?> audioUrl = const Value.absent(),
    Value<DateTime?> audioUrlExpiresAt = const Value.absent(),
    Value<String?> thumbnailUrl = const Value.absent(),
    DateTime? updatedAt,
  }) => LocalSermon(
    id: id ?? this.id,
    title: title ?? this.title,
    speaker: speaker ?? this.speaker,
    sermonDate: sermonDate ?? this.sermonDate,
    series: series.present ? series.value : this.series,
    primaryReference: primaryReference.present
        ? primaryReference.value
        : this.primaryReference,
    durationSeconds: durationSeconds ?? this.durationSeconds,
    summary: summary.present ? summary.value : this.summary,
    transcriptText: transcriptText.present
        ? transcriptText.value
        : this.transcriptText,
    transcriptSource: transcriptSource.present
        ? transcriptSource.value
        : this.transcriptSource,
    transcriptUpdatedAt: transcriptUpdatedAt.present
        ? transcriptUpdatedAt.value
        : this.transcriptUpdatedAt,
    audioUrl: audioUrl.present ? audioUrl.value : this.audioUrl,
    audioUrlExpiresAt: audioUrlExpiresAt.present
        ? audioUrlExpiresAt.value
        : this.audioUrlExpiresAt,
    thumbnailUrl: thumbnailUrl.present ? thumbnailUrl.value : this.thumbnailUrl,
    updatedAt: updatedAt ?? this.updatedAt,
  );
  LocalSermon copyWithCompanion(LocalSermonsCompanion data) {
    return LocalSermon(
      id: data.id.present ? data.id.value : this.id,
      title: data.title.present ? data.title.value : this.title,
      speaker: data.speaker.present ? data.speaker.value : this.speaker,
      sermonDate: data.sermonDate.present
          ? data.sermonDate.value
          : this.sermonDate,
      series: data.series.present ? data.series.value : this.series,
      primaryReference: data.primaryReference.present
          ? data.primaryReference.value
          : this.primaryReference,
      durationSeconds: data.durationSeconds.present
          ? data.durationSeconds.value
          : this.durationSeconds,
      summary: data.summary.present ? data.summary.value : this.summary,
      transcriptText: data.transcriptText.present
          ? data.transcriptText.value
          : this.transcriptText,
      transcriptSource: data.transcriptSource.present
          ? data.transcriptSource.value
          : this.transcriptSource,
      transcriptUpdatedAt: data.transcriptUpdatedAt.present
          ? data.transcriptUpdatedAt.value
          : this.transcriptUpdatedAt,
      audioUrl: data.audioUrl.present ? data.audioUrl.value : this.audioUrl,
      audioUrlExpiresAt: data.audioUrlExpiresAt.present
          ? data.audioUrlExpiresAt.value
          : this.audioUrlExpiresAt,
      thumbnailUrl: data.thumbnailUrl.present
          ? data.thumbnailUrl.value
          : this.thumbnailUrl,
      updatedAt: data.updatedAt.present ? data.updatedAt.value : this.updatedAt,
    );
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermon(')
          ..write('id: $id, ')
          ..write('title: $title, ')
          ..write('speaker: $speaker, ')
          ..write('sermonDate: $sermonDate, ')
          ..write('series: $series, ')
          ..write('primaryReference: $primaryReference, ')
          ..write('durationSeconds: $durationSeconds, ')
          ..write('summary: $summary, ')
          ..write('transcriptText: $transcriptText, ')
          ..write('transcriptSource: $transcriptSource, ')
          ..write('transcriptUpdatedAt: $transcriptUpdatedAt, ')
          ..write('audioUrl: $audioUrl, ')
          ..write('audioUrlExpiresAt: $audioUrlExpiresAt, ')
          ..write('thumbnailUrl: $thumbnailUrl, ')
          ..write('updatedAt: $updatedAt')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode => Object.hash(
    id,
    title,
    speaker,
    sermonDate,
    series,
    primaryReference,
    durationSeconds,
    summary,
    transcriptText,
    transcriptSource,
    transcriptUpdatedAt,
    audioUrl,
    audioUrlExpiresAt,
    thumbnailUrl,
    updatedAt,
  );
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is LocalSermon &&
          other.id == this.id &&
          other.title == this.title &&
          other.speaker == this.speaker &&
          other.sermonDate == this.sermonDate &&
          other.series == this.series &&
          other.primaryReference == this.primaryReference &&
          other.durationSeconds == this.durationSeconds &&
          other.summary == this.summary &&
          other.transcriptText == this.transcriptText &&
          other.transcriptSource == this.transcriptSource &&
          other.transcriptUpdatedAt == this.transcriptUpdatedAt &&
          other.audioUrl == this.audioUrl &&
          other.audioUrlExpiresAt == this.audioUrlExpiresAt &&
          other.thumbnailUrl == this.thumbnailUrl &&
          other.updatedAt == this.updatedAt);
}

class LocalSermonsCompanion extends UpdateCompanion<LocalSermon> {
  final Value<String> id;
  final Value<String> title;
  final Value<String> speaker;
  final Value<DateTime> sermonDate;
  final Value<String?> series;
  final Value<String?> primaryReference;
  final Value<int> durationSeconds;
  final Value<String?> summary;
  final Value<String?> transcriptText;
  final Value<String?> transcriptSource;
  final Value<String?> transcriptUpdatedAt;
  final Value<String?> audioUrl;
  final Value<DateTime?> audioUrlExpiresAt;
  final Value<String?> thumbnailUrl;
  final Value<DateTime> updatedAt;
  final Value<int> rowid;
  const LocalSermonsCompanion({
    this.id = const Value.absent(),
    this.title = const Value.absent(),
    this.speaker = const Value.absent(),
    this.sermonDate = const Value.absent(),
    this.series = const Value.absent(),
    this.primaryReference = const Value.absent(),
    this.durationSeconds = const Value.absent(),
    this.summary = const Value.absent(),
    this.transcriptText = const Value.absent(),
    this.transcriptSource = const Value.absent(),
    this.transcriptUpdatedAt = const Value.absent(),
    this.audioUrl = const Value.absent(),
    this.audioUrlExpiresAt = const Value.absent(),
    this.thumbnailUrl = const Value.absent(),
    this.updatedAt = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  LocalSermonsCompanion.insert({
    required String id,
    required String title,
    required String speaker,
    required DateTime sermonDate,
    this.series = const Value.absent(),
    this.primaryReference = const Value.absent(),
    required int durationSeconds,
    this.summary = const Value.absent(),
    this.transcriptText = const Value.absent(),
    this.transcriptSource = const Value.absent(),
    this.transcriptUpdatedAt = const Value.absent(),
    this.audioUrl = const Value.absent(),
    this.audioUrlExpiresAt = const Value.absent(),
    this.thumbnailUrl = const Value.absent(),
    required DateTime updatedAt,
    this.rowid = const Value.absent(),
  }) : id = Value(id),
       title = Value(title),
       speaker = Value(speaker),
       sermonDate = Value(sermonDate),
       durationSeconds = Value(durationSeconds),
       updatedAt = Value(updatedAt);
  static Insertable<LocalSermon> custom({
    Expression<String>? id,
    Expression<String>? title,
    Expression<String>? speaker,
    Expression<DateTime>? sermonDate,
    Expression<String>? series,
    Expression<String>? primaryReference,
    Expression<int>? durationSeconds,
    Expression<String>? summary,
    Expression<String>? transcriptText,
    Expression<String>? transcriptSource,
    Expression<String>? transcriptUpdatedAt,
    Expression<String>? audioUrl,
    Expression<DateTime>? audioUrlExpiresAt,
    Expression<String>? thumbnailUrl,
    Expression<DateTime>? updatedAt,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (id != null) 'id': id,
      if (title != null) 'title': title,
      if (speaker != null) 'speaker': speaker,
      if (sermonDate != null) 'sermon_date': sermonDate,
      if (series != null) 'series': series,
      if (primaryReference != null) 'primary_reference': primaryReference,
      if (durationSeconds != null) 'duration_seconds': durationSeconds,
      if (summary != null) 'summary': summary,
      if (transcriptText != null) 'transcript_text': transcriptText,
      if (transcriptSource != null) 'transcript_source': transcriptSource,
      if (transcriptUpdatedAt != null)
        'transcript_updated_at': transcriptUpdatedAt,
      if (audioUrl != null) 'audio_url': audioUrl,
      if (audioUrlExpiresAt != null) 'audio_url_expires_at': audioUrlExpiresAt,
      if (thumbnailUrl != null) 'thumbnail_url': thumbnailUrl,
      if (updatedAt != null) 'updated_at': updatedAt,
      if (rowid != null) 'rowid': rowid,
    });
  }

  LocalSermonsCompanion copyWith({
    Value<String>? id,
    Value<String>? title,
    Value<String>? speaker,
    Value<DateTime>? sermonDate,
    Value<String?>? series,
    Value<String?>? primaryReference,
    Value<int>? durationSeconds,
    Value<String?>? summary,
    Value<String?>? transcriptText,
    Value<String?>? transcriptSource,
    Value<String?>? transcriptUpdatedAt,
    Value<String?>? audioUrl,
    Value<DateTime?>? audioUrlExpiresAt,
    Value<String?>? thumbnailUrl,
    Value<DateTime>? updatedAt,
    Value<int>? rowid,
  }) {
    return LocalSermonsCompanion(
      id: id ?? this.id,
      title: title ?? this.title,
      speaker: speaker ?? this.speaker,
      sermonDate: sermonDate ?? this.sermonDate,
      series: series ?? this.series,
      primaryReference: primaryReference ?? this.primaryReference,
      durationSeconds: durationSeconds ?? this.durationSeconds,
      summary: summary ?? this.summary,
      transcriptText: transcriptText ?? this.transcriptText,
      transcriptSource: transcriptSource ?? this.transcriptSource,
      transcriptUpdatedAt: transcriptUpdatedAt ?? this.transcriptUpdatedAt,
      audioUrl: audioUrl ?? this.audioUrl,
      audioUrlExpiresAt: audioUrlExpiresAt ?? this.audioUrlExpiresAt,
      thumbnailUrl: thumbnailUrl ?? this.thumbnailUrl,
      updatedAt: updatedAt ?? this.updatedAt,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (id.present) {
      map['id'] = Variable<String>(id.value);
    }
    if (title.present) {
      map['title'] = Variable<String>(title.value);
    }
    if (speaker.present) {
      map['speaker'] = Variable<String>(speaker.value);
    }
    if (sermonDate.present) {
      map['sermon_date'] = Variable<DateTime>(sermonDate.value);
    }
    if (series.present) {
      map['series'] = Variable<String>(series.value);
    }
    if (primaryReference.present) {
      map['primary_reference'] = Variable<String>(primaryReference.value);
    }
    if (durationSeconds.present) {
      map['duration_seconds'] = Variable<int>(durationSeconds.value);
    }
    if (summary.present) {
      map['summary'] = Variable<String>(summary.value);
    }
    if (transcriptText.present) {
      map['transcript_text'] = Variable<String>(transcriptText.value);
    }
    if (transcriptSource.present) {
      map['transcript_source'] = Variable<String>(transcriptSource.value);
    }
    if (transcriptUpdatedAt.present) {
      map['transcript_updated_at'] = Variable<String>(
        transcriptUpdatedAt.value,
      );
    }
    if (audioUrl.present) {
      map['audio_url'] = Variable<String>(audioUrl.value);
    }
    if (audioUrlExpiresAt.present) {
      map['audio_url_expires_at'] = Variable<DateTime>(audioUrlExpiresAt.value);
    }
    if (thumbnailUrl.present) {
      map['thumbnail_url'] = Variable<String>(thumbnailUrl.value);
    }
    if (updatedAt.present) {
      map['updated_at'] = Variable<DateTime>(updatedAt.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonsCompanion(')
          ..write('id: $id, ')
          ..write('title: $title, ')
          ..write('speaker: $speaker, ')
          ..write('sermonDate: $sermonDate, ')
          ..write('series: $series, ')
          ..write('primaryReference: $primaryReference, ')
          ..write('durationSeconds: $durationSeconds, ')
          ..write('summary: $summary, ')
          ..write('transcriptText: $transcriptText, ')
          ..write('transcriptSource: $transcriptSource, ')
          ..write('transcriptUpdatedAt: $transcriptUpdatedAt, ')
          ..write('audioUrl: $audioUrl, ')
          ..write('audioUrlExpiresAt: $audioUrlExpiresAt, ')
          ..write('thumbnailUrl: $thumbnailUrl, ')
          ..write('updatedAt: $updatedAt, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $LocalSermonTopicsTable extends LocalSermonTopics
    with TableInfo<$LocalSermonTopicsTable, LocalSermonTopic> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $LocalSermonTopicsTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _sermonIdMeta = const VerificationMeta(
    'sermonId',
  );
  @override
  late final GeneratedColumn<String> sermonId = GeneratedColumn<String>(
    'sermon_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
    defaultConstraints: GeneratedColumn.constraintIsAlways(
      'REFERENCES local_sermons (id)',
    ),
  );
  static const VerificationMeta _topicMeta = const VerificationMeta('topic');
  @override
  late final GeneratedColumn<String> topic = GeneratedColumn<String>(
    'topic',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _positionMeta = const VerificationMeta(
    'position',
  );
  @override
  late final GeneratedColumn<int> position = GeneratedColumn<int>(
    'position',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [sermonId, topic, position];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'local_sermon_topics';
  @override
  VerificationContext validateIntegrity(
    Insertable<LocalSermonTopic> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('sermon_id')) {
      context.handle(
        _sermonIdMeta,
        sermonId.isAcceptableOrUnknown(data['sermon_id']!, _sermonIdMeta),
      );
    } else if (isInserting) {
      context.missing(_sermonIdMeta);
    }
    if (data.containsKey('topic')) {
      context.handle(
        _topicMeta,
        topic.isAcceptableOrUnknown(data['topic']!, _topicMeta),
      );
    } else if (isInserting) {
      context.missing(_topicMeta);
    }
    if (data.containsKey('position')) {
      context.handle(
        _positionMeta,
        position.isAcceptableOrUnknown(data['position']!, _positionMeta),
      );
    } else if (isInserting) {
      context.missing(_positionMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {sermonId, topic};
  @override
  LocalSermonTopic map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return LocalSermonTopic(
      sermonId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}sermon_id'],
      )!,
      topic: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}topic'],
      )!,
      position: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}position'],
      )!,
    );
  }

  @override
  $LocalSermonTopicsTable createAlias(String alias) {
    return $LocalSermonTopicsTable(attachedDatabase, alias);
  }
}

class LocalSermonTopic extends DataClass
    implements Insertable<LocalSermonTopic> {
  final String sermonId;
  final String topic;
  final int position;
  const LocalSermonTopic({
    required this.sermonId,
    required this.topic,
    required this.position,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['sermon_id'] = Variable<String>(sermonId);
    map['topic'] = Variable<String>(topic);
    map['position'] = Variable<int>(position);
    return map;
  }

  LocalSermonTopicsCompanion toCompanion(bool nullToAbsent) {
    return LocalSermonTopicsCompanion(
      sermonId: Value(sermonId),
      topic: Value(topic),
      position: Value(position),
    );
  }

  factory LocalSermonTopic.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return LocalSermonTopic(
      sermonId: serializer.fromJson<String>(json['sermonId']),
      topic: serializer.fromJson<String>(json['topic']),
      position: serializer.fromJson<int>(json['position']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'sermonId': serializer.toJson<String>(sermonId),
      'topic': serializer.toJson<String>(topic),
      'position': serializer.toJson<int>(position),
    };
  }

  LocalSermonTopic copyWith({String? sermonId, String? topic, int? position}) =>
      LocalSermonTopic(
        sermonId: sermonId ?? this.sermonId,
        topic: topic ?? this.topic,
        position: position ?? this.position,
      );
  LocalSermonTopic copyWithCompanion(LocalSermonTopicsCompanion data) {
    return LocalSermonTopic(
      sermonId: data.sermonId.present ? data.sermonId.value : this.sermonId,
      topic: data.topic.present ? data.topic.value : this.topic,
      position: data.position.present ? data.position.value : this.position,
    );
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonTopic(')
          ..write('sermonId: $sermonId, ')
          ..write('topic: $topic, ')
          ..write('position: $position')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode => Object.hash(sermonId, topic, position);
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is LocalSermonTopic &&
          other.sermonId == this.sermonId &&
          other.topic == this.topic &&
          other.position == this.position);
}

class LocalSermonTopicsCompanion extends UpdateCompanion<LocalSermonTopic> {
  final Value<String> sermonId;
  final Value<String> topic;
  final Value<int> position;
  final Value<int> rowid;
  const LocalSermonTopicsCompanion({
    this.sermonId = const Value.absent(),
    this.topic = const Value.absent(),
    this.position = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  LocalSermonTopicsCompanion.insert({
    required String sermonId,
    required String topic,
    required int position,
    this.rowid = const Value.absent(),
  }) : sermonId = Value(sermonId),
       topic = Value(topic),
       position = Value(position);
  static Insertable<LocalSermonTopic> custom({
    Expression<String>? sermonId,
    Expression<String>? topic,
    Expression<int>? position,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (sermonId != null) 'sermon_id': sermonId,
      if (topic != null) 'topic': topic,
      if (position != null) 'position': position,
      if (rowid != null) 'rowid': rowid,
    });
  }

  LocalSermonTopicsCompanion copyWith({
    Value<String>? sermonId,
    Value<String>? topic,
    Value<int>? position,
    Value<int>? rowid,
  }) {
    return LocalSermonTopicsCompanion(
      sermonId: sermonId ?? this.sermonId,
      topic: topic ?? this.topic,
      position: position ?? this.position,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (sermonId.present) {
      map['sermon_id'] = Variable<String>(sermonId.value);
    }
    if (topic.present) {
      map['topic'] = Variable<String>(topic.value);
    }
    if (position.present) {
      map['position'] = Variable<int>(position.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonTopicsCompanion(')
          ..write('sermonId: $sermonId, ')
          ..write('topic: $topic, ')
          ..write('position: $position, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $LocalSermonOutlinesTable extends LocalSermonOutlines
    with TableInfo<$LocalSermonOutlinesTable, LocalSermonOutline> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $LocalSermonOutlinesTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _idMeta = const VerificationMeta('id');
  @override
  late final GeneratedColumn<String> id = GeneratedColumn<String>(
    'id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _sermonIdMeta = const VerificationMeta(
    'sermonId',
  );
  @override
  late final GeneratedColumn<String> sermonId = GeneratedColumn<String>(
    'sermon_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
    defaultConstraints: GeneratedColumn.constraintIsAlways(
      'REFERENCES local_sermons (id)',
    ),
  );
  static const VerificationMeta _titleMeta = const VerificationMeta('title');
  @override
  late final GeneratedColumn<String> title = GeneratedColumn<String>(
    'title',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _summaryMeta = const VerificationMeta(
    'summary',
  );
  @override
  late final GeneratedColumn<String> summary = GeneratedColumn<String>(
    'summary',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _startSecondsMeta = const VerificationMeta(
    'startSeconds',
  );
  @override
  late final GeneratedColumn<int> startSeconds = GeneratedColumn<int>(
    'start_seconds',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _positionMeta = const VerificationMeta(
    'position',
  );
  @override
  late final GeneratedColumn<int> position = GeneratedColumn<int>(
    'position',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [
    id,
    sermonId,
    title,
    summary,
    startSeconds,
    position,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'local_sermon_outlines';
  @override
  VerificationContext validateIntegrity(
    Insertable<LocalSermonOutline> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('id')) {
      context.handle(_idMeta, id.isAcceptableOrUnknown(data['id']!, _idMeta));
    } else if (isInserting) {
      context.missing(_idMeta);
    }
    if (data.containsKey('sermon_id')) {
      context.handle(
        _sermonIdMeta,
        sermonId.isAcceptableOrUnknown(data['sermon_id']!, _sermonIdMeta),
      );
    } else if (isInserting) {
      context.missing(_sermonIdMeta);
    }
    if (data.containsKey('title')) {
      context.handle(
        _titleMeta,
        title.isAcceptableOrUnknown(data['title']!, _titleMeta),
      );
    } else if (isInserting) {
      context.missing(_titleMeta);
    }
    if (data.containsKey('summary')) {
      context.handle(
        _summaryMeta,
        summary.isAcceptableOrUnknown(data['summary']!, _summaryMeta),
      );
    } else if (isInserting) {
      context.missing(_summaryMeta);
    }
    if (data.containsKey('start_seconds')) {
      context.handle(
        _startSecondsMeta,
        startSeconds.isAcceptableOrUnknown(
          data['start_seconds']!,
          _startSecondsMeta,
        ),
      );
    } else if (isInserting) {
      context.missing(_startSecondsMeta);
    }
    if (data.containsKey('position')) {
      context.handle(
        _positionMeta,
        position.isAcceptableOrUnknown(data['position']!, _positionMeta),
      );
    } else if (isInserting) {
      context.missing(_positionMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {id};
  @override
  LocalSermonOutline map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return LocalSermonOutline(
      id: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}id'],
      )!,
      sermonId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}sermon_id'],
      )!,
      title: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}title'],
      )!,
      summary: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}summary'],
      )!,
      startSeconds: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}start_seconds'],
      )!,
      position: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}position'],
      )!,
    );
  }

  @override
  $LocalSermonOutlinesTable createAlias(String alias) {
    return $LocalSermonOutlinesTable(attachedDatabase, alias);
  }
}

class LocalSermonOutline extends DataClass
    implements Insertable<LocalSermonOutline> {
  final String id;
  final String sermonId;
  final String title;
  final String summary;
  final int startSeconds;
  final int position;
  const LocalSermonOutline({
    required this.id,
    required this.sermonId,
    required this.title,
    required this.summary,
    required this.startSeconds,
    required this.position,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['id'] = Variable<String>(id);
    map['sermon_id'] = Variable<String>(sermonId);
    map['title'] = Variable<String>(title);
    map['summary'] = Variable<String>(summary);
    map['start_seconds'] = Variable<int>(startSeconds);
    map['position'] = Variable<int>(position);
    return map;
  }

  LocalSermonOutlinesCompanion toCompanion(bool nullToAbsent) {
    return LocalSermonOutlinesCompanion(
      id: Value(id),
      sermonId: Value(sermonId),
      title: Value(title),
      summary: Value(summary),
      startSeconds: Value(startSeconds),
      position: Value(position),
    );
  }

  factory LocalSermonOutline.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return LocalSermonOutline(
      id: serializer.fromJson<String>(json['id']),
      sermonId: serializer.fromJson<String>(json['sermonId']),
      title: serializer.fromJson<String>(json['title']),
      summary: serializer.fromJson<String>(json['summary']),
      startSeconds: serializer.fromJson<int>(json['startSeconds']),
      position: serializer.fromJson<int>(json['position']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'id': serializer.toJson<String>(id),
      'sermonId': serializer.toJson<String>(sermonId),
      'title': serializer.toJson<String>(title),
      'summary': serializer.toJson<String>(summary),
      'startSeconds': serializer.toJson<int>(startSeconds),
      'position': serializer.toJson<int>(position),
    };
  }

  LocalSermonOutline copyWith({
    String? id,
    String? sermonId,
    String? title,
    String? summary,
    int? startSeconds,
    int? position,
  }) => LocalSermonOutline(
    id: id ?? this.id,
    sermonId: sermonId ?? this.sermonId,
    title: title ?? this.title,
    summary: summary ?? this.summary,
    startSeconds: startSeconds ?? this.startSeconds,
    position: position ?? this.position,
  );
  LocalSermonOutline copyWithCompanion(LocalSermonOutlinesCompanion data) {
    return LocalSermonOutline(
      id: data.id.present ? data.id.value : this.id,
      sermonId: data.sermonId.present ? data.sermonId.value : this.sermonId,
      title: data.title.present ? data.title.value : this.title,
      summary: data.summary.present ? data.summary.value : this.summary,
      startSeconds: data.startSeconds.present
          ? data.startSeconds.value
          : this.startSeconds,
      position: data.position.present ? data.position.value : this.position,
    );
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonOutline(')
          ..write('id: $id, ')
          ..write('sermonId: $sermonId, ')
          ..write('title: $title, ')
          ..write('summary: $summary, ')
          ..write('startSeconds: $startSeconds, ')
          ..write('position: $position')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode =>
      Object.hash(id, sermonId, title, summary, startSeconds, position);
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is LocalSermonOutline &&
          other.id == this.id &&
          other.sermonId == this.sermonId &&
          other.title == this.title &&
          other.summary == this.summary &&
          other.startSeconds == this.startSeconds &&
          other.position == this.position);
}

class LocalSermonOutlinesCompanion extends UpdateCompanion<LocalSermonOutline> {
  final Value<String> id;
  final Value<String> sermonId;
  final Value<String> title;
  final Value<String> summary;
  final Value<int> startSeconds;
  final Value<int> position;
  final Value<int> rowid;
  const LocalSermonOutlinesCompanion({
    this.id = const Value.absent(),
    this.sermonId = const Value.absent(),
    this.title = const Value.absent(),
    this.summary = const Value.absent(),
    this.startSeconds = const Value.absent(),
    this.position = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  LocalSermonOutlinesCompanion.insert({
    required String id,
    required String sermonId,
    required String title,
    required String summary,
    required int startSeconds,
    required int position,
    this.rowid = const Value.absent(),
  }) : id = Value(id),
       sermonId = Value(sermonId),
       title = Value(title),
       summary = Value(summary),
       startSeconds = Value(startSeconds),
       position = Value(position);
  static Insertable<LocalSermonOutline> custom({
    Expression<String>? id,
    Expression<String>? sermonId,
    Expression<String>? title,
    Expression<String>? summary,
    Expression<int>? startSeconds,
    Expression<int>? position,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (id != null) 'id': id,
      if (sermonId != null) 'sermon_id': sermonId,
      if (title != null) 'title': title,
      if (summary != null) 'summary': summary,
      if (startSeconds != null) 'start_seconds': startSeconds,
      if (position != null) 'position': position,
      if (rowid != null) 'rowid': rowid,
    });
  }

  LocalSermonOutlinesCompanion copyWith({
    Value<String>? id,
    Value<String>? sermonId,
    Value<String>? title,
    Value<String>? summary,
    Value<int>? startSeconds,
    Value<int>? position,
    Value<int>? rowid,
  }) {
    return LocalSermonOutlinesCompanion(
      id: id ?? this.id,
      sermonId: sermonId ?? this.sermonId,
      title: title ?? this.title,
      summary: summary ?? this.summary,
      startSeconds: startSeconds ?? this.startSeconds,
      position: position ?? this.position,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (id.present) {
      map['id'] = Variable<String>(id.value);
    }
    if (sermonId.present) {
      map['sermon_id'] = Variable<String>(sermonId.value);
    }
    if (title.present) {
      map['title'] = Variable<String>(title.value);
    }
    if (summary.present) {
      map['summary'] = Variable<String>(summary.value);
    }
    if (startSeconds.present) {
      map['start_seconds'] = Variable<int>(startSeconds.value);
    }
    if (position.present) {
      map['position'] = Variable<int>(position.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonOutlinesCompanion(')
          ..write('id: $id, ')
          ..write('sermonId: $sermonId, ')
          ..write('title: $title, ')
          ..write('summary: $summary, ')
          ..write('startSeconds: $startSeconds, ')
          ..write('position: $position, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $LocalSermonReferencesTable extends LocalSermonReferences
    with TableInfo<$LocalSermonReferencesTable, LocalSermonReference> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $LocalSermonReferencesTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _idMeta = const VerificationMeta('id');
  @override
  late final GeneratedColumn<String> id = GeneratedColumn<String>(
    'id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _sermonIdMeta = const VerificationMeta(
    'sermonId',
  );
  @override
  late final GeneratedColumn<String> sermonId = GeneratedColumn<String>(
    'sermon_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
    defaultConstraints: GeneratedColumn.constraintIsAlways(
      'REFERENCES local_sermons (id)',
    ),
  );
  static const VerificationMeta _verseIdMeta = const VerificationMeta(
    'verseId',
  );
  @override
  late final GeneratedColumn<String> verseId = GeneratedColumn<String>(
    'verse_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _referenceTextMeta = const VerificationMeta(
    'referenceText',
  );
  @override
  late final GeneratedColumn<String> referenceText = GeneratedColumn<String>(
    'reference_text',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _noteMeta = const VerificationMeta('note');
  @override
  late final GeneratedColumn<String> note = GeneratedColumn<String>(
    'note',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _startSecondsMeta = const VerificationMeta(
    'startSeconds',
  );
  @override
  late final GeneratedColumn<int> startSeconds = GeneratedColumn<int>(
    'start_seconds',
    aliasedName,
    true,
    type: DriftSqlType.int,
    requiredDuringInsert: false,
  );
  @override
  List<GeneratedColumn> get $columns => [
    id,
    sermonId,
    verseId,
    referenceText,
    note,
    startSeconds,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'local_sermon_references';
  @override
  VerificationContext validateIntegrity(
    Insertable<LocalSermonReference> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('id')) {
      context.handle(_idMeta, id.isAcceptableOrUnknown(data['id']!, _idMeta));
    } else if (isInserting) {
      context.missing(_idMeta);
    }
    if (data.containsKey('sermon_id')) {
      context.handle(
        _sermonIdMeta,
        sermonId.isAcceptableOrUnknown(data['sermon_id']!, _sermonIdMeta),
      );
    } else if (isInserting) {
      context.missing(_sermonIdMeta);
    }
    if (data.containsKey('verse_id')) {
      context.handle(
        _verseIdMeta,
        verseId.isAcceptableOrUnknown(data['verse_id']!, _verseIdMeta),
      );
    } else if (isInserting) {
      context.missing(_verseIdMeta);
    }
    if (data.containsKey('reference_text')) {
      context.handle(
        _referenceTextMeta,
        referenceText.isAcceptableOrUnknown(
          data['reference_text']!,
          _referenceTextMeta,
        ),
      );
    } else if (isInserting) {
      context.missing(_referenceTextMeta);
    }
    if (data.containsKey('note')) {
      context.handle(
        _noteMeta,
        note.isAcceptableOrUnknown(data['note']!, _noteMeta),
      );
    }
    if (data.containsKey('start_seconds')) {
      context.handle(
        _startSecondsMeta,
        startSeconds.isAcceptableOrUnknown(
          data['start_seconds']!,
          _startSecondsMeta,
        ),
      );
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {id};
  @override
  LocalSermonReference map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return LocalSermonReference(
      id: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}id'],
      )!,
      sermonId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}sermon_id'],
      )!,
      verseId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}verse_id'],
      )!,
      referenceText: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}reference_text'],
      )!,
      note: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}note'],
      ),
      startSeconds: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}start_seconds'],
      ),
    );
  }

  @override
  $LocalSermonReferencesTable createAlias(String alias) {
    return $LocalSermonReferencesTable(attachedDatabase, alias);
  }
}

class LocalSermonReference extends DataClass
    implements Insertable<LocalSermonReference> {
  final String id;
  final String sermonId;
  final String verseId;
  final String referenceText;
  final String? note;
  final int? startSeconds;
  const LocalSermonReference({
    required this.id,
    required this.sermonId,
    required this.verseId,
    required this.referenceText,
    this.note,
    this.startSeconds,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['id'] = Variable<String>(id);
    map['sermon_id'] = Variable<String>(sermonId);
    map['verse_id'] = Variable<String>(verseId);
    map['reference_text'] = Variable<String>(referenceText);
    if (!nullToAbsent || note != null) {
      map['note'] = Variable<String>(note);
    }
    if (!nullToAbsent || startSeconds != null) {
      map['start_seconds'] = Variable<int>(startSeconds);
    }
    return map;
  }

  LocalSermonReferencesCompanion toCompanion(bool nullToAbsent) {
    return LocalSermonReferencesCompanion(
      id: Value(id),
      sermonId: Value(sermonId),
      verseId: Value(verseId),
      referenceText: Value(referenceText),
      note: note == null && nullToAbsent ? const Value.absent() : Value(note),
      startSeconds: startSeconds == null && nullToAbsent
          ? const Value.absent()
          : Value(startSeconds),
    );
  }

  factory LocalSermonReference.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return LocalSermonReference(
      id: serializer.fromJson<String>(json['id']),
      sermonId: serializer.fromJson<String>(json['sermonId']),
      verseId: serializer.fromJson<String>(json['verseId']),
      referenceText: serializer.fromJson<String>(json['referenceText']),
      note: serializer.fromJson<String?>(json['note']),
      startSeconds: serializer.fromJson<int?>(json['startSeconds']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'id': serializer.toJson<String>(id),
      'sermonId': serializer.toJson<String>(sermonId),
      'verseId': serializer.toJson<String>(verseId),
      'referenceText': serializer.toJson<String>(referenceText),
      'note': serializer.toJson<String?>(note),
      'startSeconds': serializer.toJson<int?>(startSeconds),
    };
  }

  LocalSermonReference copyWith({
    String? id,
    String? sermonId,
    String? verseId,
    String? referenceText,
    Value<String?> note = const Value.absent(),
    Value<int?> startSeconds = const Value.absent(),
  }) => LocalSermonReference(
    id: id ?? this.id,
    sermonId: sermonId ?? this.sermonId,
    verseId: verseId ?? this.verseId,
    referenceText: referenceText ?? this.referenceText,
    note: note.present ? note.value : this.note,
    startSeconds: startSeconds.present ? startSeconds.value : this.startSeconds,
  );
  LocalSermonReference copyWithCompanion(LocalSermonReferencesCompanion data) {
    return LocalSermonReference(
      id: data.id.present ? data.id.value : this.id,
      sermonId: data.sermonId.present ? data.sermonId.value : this.sermonId,
      verseId: data.verseId.present ? data.verseId.value : this.verseId,
      referenceText: data.referenceText.present
          ? data.referenceText.value
          : this.referenceText,
      note: data.note.present ? data.note.value : this.note,
      startSeconds: data.startSeconds.present
          ? data.startSeconds.value
          : this.startSeconds,
    );
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonReference(')
          ..write('id: $id, ')
          ..write('sermonId: $sermonId, ')
          ..write('verseId: $verseId, ')
          ..write('referenceText: $referenceText, ')
          ..write('note: $note, ')
          ..write('startSeconds: $startSeconds')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode =>
      Object.hash(id, sermonId, verseId, referenceText, note, startSeconds);
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is LocalSermonReference &&
          other.id == this.id &&
          other.sermonId == this.sermonId &&
          other.verseId == this.verseId &&
          other.referenceText == this.referenceText &&
          other.note == this.note &&
          other.startSeconds == this.startSeconds);
}

class LocalSermonReferencesCompanion
    extends UpdateCompanion<LocalSermonReference> {
  final Value<String> id;
  final Value<String> sermonId;
  final Value<String> verseId;
  final Value<String> referenceText;
  final Value<String?> note;
  final Value<int?> startSeconds;
  final Value<int> rowid;
  const LocalSermonReferencesCompanion({
    this.id = const Value.absent(),
    this.sermonId = const Value.absent(),
    this.verseId = const Value.absent(),
    this.referenceText = const Value.absent(),
    this.note = const Value.absent(),
    this.startSeconds = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  LocalSermonReferencesCompanion.insert({
    required String id,
    required String sermonId,
    required String verseId,
    required String referenceText,
    this.note = const Value.absent(),
    this.startSeconds = const Value.absent(),
    this.rowid = const Value.absent(),
  }) : id = Value(id),
       sermonId = Value(sermonId),
       verseId = Value(verseId),
       referenceText = Value(referenceText);
  static Insertable<LocalSermonReference> custom({
    Expression<String>? id,
    Expression<String>? sermonId,
    Expression<String>? verseId,
    Expression<String>? referenceText,
    Expression<String>? note,
    Expression<int>? startSeconds,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (id != null) 'id': id,
      if (sermonId != null) 'sermon_id': sermonId,
      if (verseId != null) 'verse_id': verseId,
      if (referenceText != null) 'reference_text': referenceText,
      if (note != null) 'note': note,
      if (startSeconds != null) 'start_seconds': startSeconds,
      if (rowid != null) 'rowid': rowid,
    });
  }

  LocalSermonReferencesCompanion copyWith({
    Value<String>? id,
    Value<String>? sermonId,
    Value<String>? verseId,
    Value<String>? referenceText,
    Value<String?>? note,
    Value<int?>? startSeconds,
    Value<int>? rowid,
  }) {
    return LocalSermonReferencesCompanion(
      id: id ?? this.id,
      sermonId: sermonId ?? this.sermonId,
      verseId: verseId ?? this.verseId,
      referenceText: referenceText ?? this.referenceText,
      note: note ?? this.note,
      startSeconds: startSeconds ?? this.startSeconds,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (id.present) {
      map['id'] = Variable<String>(id.value);
    }
    if (sermonId.present) {
      map['sermon_id'] = Variable<String>(sermonId.value);
    }
    if (verseId.present) {
      map['verse_id'] = Variable<String>(verseId.value);
    }
    if (referenceText.present) {
      map['reference_text'] = Variable<String>(referenceText.value);
    }
    if (note.present) {
      map['note'] = Variable<String>(note.value);
    }
    if (startSeconds.present) {
      map['start_seconds'] = Variable<int>(startSeconds.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonReferencesCompanion(')
          ..write('id: $id, ')
          ..write('sermonId: $sermonId, ')
          ..write('verseId: $verseId, ')
          ..write('referenceText: $referenceText, ')
          ..write('note: $note, ')
          ..write('startSeconds: $startSeconds, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $LocalSermonProgressTable extends LocalSermonProgress
    with TableInfo<$LocalSermonProgressTable, LocalSermonProgressEntry> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $LocalSermonProgressTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _accountKeyMeta = const VerificationMeta(
    'accountKey',
  );
  @override
  late final GeneratedColumn<String> accountKey = GeneratedColumn<String>(
    'account_key',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _sermonIdMeta = const VerificationMeta(
    'sermonId',
  );
  @override
  late final GeneratedColumn<String> sermonId = GeneratedColumn<String>(
    'sermon_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _positionSecondsMeta = const VerificationMeta(
    'positionSeconds',
  );
  @override
  late final GeneratedColumn<int> positionSeconds = GeneratedColumn<int>(
    'position_seconds',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _updatedAtMeta = const VerificationMeta(
    'updatedAt',
  );
  @override
  late final GeneratedColumn<DateTime> updatedAt = GeneratedColumn<DateTime>(
    'updated_at',
    aliasedName,
    false,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [
    accountKey,
    sermonId,
    positionSeconds,
    updatedAt,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'local_sermon_progress';
  @override
  VerificationContext validateIntegrity(
    Insertable<LocalSermonProgressEntry> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('account_key')) {
      context.handle(
        _accountKeyMeta,
        accountKey.isAcceptableOrUnknown(data['account_key']!, _accountKeyMeta),
      );
    } else if (isInserting) {
      context.missing(_accountKeyMeta);
    }
    if (data.containsKey('sermon_id')) {
      context.handle(
        _sermonIdMeta,
        sermonId.isAcceptableOrUnknown(data['sermon_id']!, _sermonIdMeta),
      );
    } else if (isInserting) {
      context.missing(_sermonIdMeta);
    }
    if (data.containsKey('position_seconds')) {
      context.handle(
        _positionSecondsMeta,
        positionSeconds.isAcceptableOrUnknown(
          data['position_seconds']!,
          _positionSecondsMeta,
        ),
      );
    } else if (isInserting) {
      context.missing(_positionSecondsMeta);
    }
    if (data.containsKey('updated_at')) {
      context.handle(
        _updatedAtMeta,
        updatedAt.isAcceptableOrUnknown(data['updated_at']!, _updatedAtMeta),
      );
    } else if (isInserting) {
      context.missing(_updatedAtMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {accountKey, sermonId};
  @override
  LocalSermonProgressEntry map(
    Map<String, dynamic> data, {
    String? tablePrefix,
  }) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return LocalSermonProgressEntry(
      accountKey: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}account_key'],
      )!,
      sermonId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}sermon_id'],
      )!,
      positionSeconds: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}position_seconds'],
      )!,
      updatedAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}updated_at'],
      )!,
    );
  }

  @override
  $LocalSermonProgressTable createAlias(String alias) {
    return $LocalSermonProgressTable(attachedDatabase, alias);
  }
}

class LocalSermonProgressEntry extends DataClass
    implements Insertable<LocalSermonProgressEntry> {
  final String accountKey;
  final String sermonId;
  final int positionSeconds;
  final DateTime updatedAt;
  const LocalSermonProgressEntry({
    required this.accountKey,
    required this.sermonId,
    required this.positionSeconds,
    required this.updatedAt,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['account_key'] = Variable<String>(accountKey);
    map['sermon_id'] = Variable<String>(sermonId);
    map['position_seconds'] = Variable<int>(positionSeconds);
    map['updated_at'] = Variable<DateTime>(updatedAt);
    return map;
  }

  LocalSermonProgressCompanion toCompanion(bool nullToAbsent) {
    return LocalSermonProgressCompanion(
      accountKey: Value(accountKey),
      sermonId: Value(sermonId),
      positionSeconds: Value(positionSeconds),
      updatedAt: Value(updatedAt),
    );
  }

  factory LocalSermonProgressEntry.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return LocalSermonProgressEntry(
      accountKey: serializer.fromJson<String>(json['accountKey']),
      sermonId: serializer.fromJson<String>(json['sermonId']),
      positionSeconds: serializer.fromJson<int>(json['positionSeconds']),
      updatedAt: serializer.fromJson<DateTime>(json['updatedAt']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'accountKey': serializer.toJson<String>(accountKey),
      'sermonId': serializer.toJson<String>(sermonId),
      'positionSeconds': serializer.toJson<int>(positionSeconds),
      'updatedAt': serializer.toJson<DateTime>(updatedAt),
    };
  }

  LocalSermonProgressEntry copyWith({
    String? accountKey,
    String? sermonId,
    int? positionSeconds,
    DateTime? updatedAt,
  }) => LocalSermonProgressEntry(
    accountKey: accountKey ?? this.accountKey,
    sermonId: sermonId ?? this.sermonId,
    positionSeconds: positionSeconds ?? this.positionSeconds,
    updatedAt: updatedAt ?? this.updatedAt,
  );
  LocalSermonProgressEntry copyWithCompanion(
    LocalSermonProgressCompanion data,
  ) {
    return LocalSermonProgressEntry(
      accountKey: data.accountKey.present
          ? data.accountKey.value
          : this.accountKey,
      sermonId: data.sermonId.present ? data.sermonId.value : this.sermonId,
      positionSeconds: data.positionSeconds.present
          ? data.positionSeconds.value
          : this.positionSeconds,
      updatedAt: data.updatedAt.present ? data.updatedAt.value : this.updatedAt,
    );
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonProgressEntry(')
          ..write('accountKey: $accountKey, ')
          ..write('sermonId: $sermonId, ')
          ..write('positionSeconds: $positionSeconds, ')
          ..write('updatedAt: $updatedAt')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode =>
      Object.hash(accountKey, sermonId, positionSeconds, updatedAt);
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is LocalSermonProgressEntry &&
          other.accountKey == this.accountKey &&
          other.sermonId == this.sermonId &&
          other.positionSeconds == this.positionSeconds &&
          other.updatedAt == this.updatedAt);
}

class LocalSermonProgressCompanion
    extends UpdateCompanion<LocalSermonProgressEntry> {
  final Value<String> accountKey;
  final Value<String> sermonId;
  final Value<int> positionSeconds;
  final Value<DateTime> updatedAt;
  final Value<int> rowid;
  const LocalSermonProgressCompanion({
    this.accountKey = const Value.absent(),
    this.sermonId = const Value.absent(),
    this.positionSeconds = const Value.absent(),
    this.updatedAt = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  LocalSermonProgressCompanion.insert({
    required String accountKey,
    required String sermonId,
    required int positionSeconds,
    required DateTime updatedAt,
    this.rowid = const Value.absent(),
  }) : accountKey = Value(accountKey),
       sermonId = Value(sermonId),
       positionSeconds = Value(positionSeconds),
       updatedAt = Value(updatedAt);
  static Insertable<LocalSermonProgressEntry> custom({
    Expression<String>? accountKey,
    Expression<String>? sermonId,
    Expression<int>? positionSeconds,
    Expression<DateTime>? updatedAt,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (accountKey != null) 'account_key': accountKey,
      if (sermonId != null) 'sermon_id': sermonId,
      if (positionSeconds != null) 'position_seconds': positionSeconds,
      if (updatedAt != null) 'updated_at': updatedAt,
      if (rowid != null) 'rowid': rowid,
    });
  }

  LocalSermonProgressCompanion copyWith({
    Value<String>? accountKey,
    Value<String>? sermonId,
    Value<int>? positionSeconds,
    Value<DateTime>? updatedAt,
    Value<int>? rowid,
  }) {
    return LocalSermonProgressCompanion(
      accountKey: accountKey ?? this.accountKey,
      sermonId: sermonId ?? this.sermonId,
      positionSeconds: positionSeconds ?? this.positionSeconds,
      updatedAt: updatedAt ?? this.updatedAt,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (accountKey.present) {
      map['account_key'] = Variable<String>(accountKey.value);
    }
    if (sermonId.present) {
      map['sermon_id'] = Variable<String>(sermonId.value);
    }
    if (positionSeconds.present) {
      map['position_seconds'] = Variable<int>(positionSeconds.value);
    }
    if (updatedAt.present) {
      map['updated_at'] = Variable<DateTime>(updatedAt.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('LocalSermonProgressCompanion(')
          ..write('accountKey: $accountKey, ')
          ..write('sermonId: $sermonId, ')
          ..write('positionSeconds: $positionSeconds, ')
          ..write('updatedAt: $updatedAt, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $LocalLifePostsTable extends LocalLifePosts
    with TableInfo<$LocalLifePostsTable, LocalLifePost> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $LocalLifePostsTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _idMeta = const VerificationMeta('id');
  @override
  late final GeneratedColumn<String> id = GeneratedColumn<String>(
    'id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _typeMeta = const VerificationMeta('type');
  @override
  late final GeneratedColumn<String> type = GeneratedColumn<String>(
    'type',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _titleMeta = const VerificationMeta('title');
  @override
  late final GeneratedColumn<String> title = GeneratedColumn<String>(
    'title',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _bodyMeta = const VerificationMeta('body');
  @override
  late final GeneratedColumn<String> body = GeneratedColumn<String>(
    'body',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _metaMeta = const VerificationMeta('meta');
  @override
  late final GeneratedColumn<String> meta = GeneratedColumn<String>(
    'meta',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant(''),
  );
  static const VerificationMeta _iconNameMeta = const VerificationMeta(
    'iconName',
  );
  @override
  late final GeneratedColumn<String> iconName = GeneratedColumn<String>(
    'icon_name',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant('church'),
  );
  static const VerificationMeta _startsAtMeta = const VerificationMeta(
    'startsAt',
  );
  @override
  late final GeneratedColumn<DateTime> startsAt = GeneratedColumn<DateTime>(
    'starts_at',
    aliasedName,
    true,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _endsAtMeta = const VerificationMeta('endsAt');
  @override
  late final GeneratedColumn<DateTime> endsAt = GeneratedColumn<DateTime>(
    'ends_at',
    aliasedName,
    true,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _visibilityMeta = const VerificationMeta(
    'visibility',
  );
  @override
  late final GeneratedColumn<String> visibility = GeneratedColumn<String>(
    'visibility',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _statusMeta = const VerificationMeta('status');
  @override
  late final GeneratedColumn<String> status = GeneratedColumn<String>(
    'status',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant('published'),
  );
  static const VerificationMeta _imageUrlMeta = const VerificationMeta(
    'imageUrl',
  );
  @override
  late final GeneratedColumn<String> imageUrl = GeneratedColumn<String>(
    'image_url',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _sortMeta = const VerificationMeta('sort');
  @override
  late final GeneratedColumn<int> sort = GeneratedColumn<int>(
    'sort',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: false,
    defaultValue: const Constant(0),
  );
  static const VerificationMeta _ctaLabelMeta = const VerificationMeta(
    'ctaLabel',
  );
  @override
  late final GeneratedColumn<String> ctaLabel = GeneratedColumn<String>(
    'cta_label',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _ctaUrlMeta = const VerificationMeta('ctaUrl');
  @override
  late final GeneratedColumn<String> ctaUrl = GeneratedColumn<String>(
    'cta_url',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _registrationEnabledMeta =
      const VerificationMeta('registrationEnabled');
  @override
  late final GeneratedColumn<bool> registrationEnabled = GeneratedColumn<bool>(
    'registration_enabled',
    aliasedName,
    false,
    type: DriftSqlType.bool,
    requiredDuringInsert: false,
    defaultConstraints: GeneratedColumn.constraintIsAlways(
      'CHECK ("registration_enabled" IN (0, 1))',
    ),
    defaultValue: const Constant(false),
  );
  static const VerificationMeta _registrationCapacityMeta =
      const VerificationMeta('registrationCapacity');
  @override
  late final GeneratedColumn<int> registrationCapacity = GeneratedColumn<int>(
    'registration_capacity',
    aliasedName,
    true,
    type: DriftSqlType.int,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _registrationDeadlineMeta =
      const VerificationMeta('registrationDeadline');
  @override
  late final GeneratedColumn<DateTime> registrationDeadline =
      GeneratedColumn<DateTime>(
        'registration_deadline',
        aliasedName,
        true,
        type: DriftSqlType.dateTime,
        requiredDuringInsert: false,
      );
  static const VerificationMeta _registrationAllowCancellationMeta =
      const VerificationMeta('registrationAllowCancellation');
  @override
  late final GeneratedColumn<bool> registrationAllowCancellation =
      GeneratedColumn<bool>(
        'registration_allow_cancellation',
        aliasedName,
        false,
        type: DriftSqlType.bool,
        requiredDuringInsert: false,
        defaultConstraints: GeneratedColumn.constraintIsAlways(
          'CHECK ("registration_allow_cancellation" IN (0, 1))',
        ),
        defaultValue: const Constant(true),
      );
  static const VerificationMeta _registrationMaxPartySizeMeta =
      const VerificationMeta('registrationMaxPartySize');
  @override
  late final GeneratedColumn<int> registrationMaxPartySize =
      GeneratedColumn<int>(
        'registration_max_party_size',
        aliasedName,
        false,
        type: DriftSqlType.int,
        requiredDuringInsert: false,
        defaultValue: const Constant(1),
      );
  static const VerificationMeta _updatedAtMeta = const VerificationMeta(
    'updatedAt',
  );
  @override
  late final GeneratedColumn<DateTime> updatedAt = GeneratedColumn<DateTime>(
    'updated_at',
    aliasedName,
    false,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [
    id,
    type,
    title,
    body,
    meta,
    iconName,
    startsAt,
    endsAt,
    visibility,
    status,
    imageUrl,
    sort,
    ctaLabel,
    ctaUrl,
    registrationEnabled,
    registrationCapacity,
    registrationDeadline,
    registrationAllowCancellation,
    registrationMaxPartySize,
    updatedAt,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'local_life_posts';
  @override
  VerificationContext validateIntegrity(
    Insertable<LocalLifePost> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('id')) {
      context.handle(_idMeta, id.isAcceptableOrUnknown(data['id']!, _idMeta));
    } else if (isInserting) {
      context.missing(_idMeta);
    }
    if (data.containsKey('type')) {
      context.handle(
        _typeMeta,
        type.isAcceptableOrUnknown(data['type']!, _typeMeta),
      );
    } else if (isInserting) {
      context.missing(_typeMeta);
    }
    if (data.containsKey('title')) {
      context.handle(
        _titleMeta,
        title.isAcceptableOrUnknown(data['title']!, _titleMeta),
      );
    } else if (isInserting) {
      context.missing(_titleMeta);
    }
    if (data.containsKey('body')) {
      context.handle(
        _bodyMeta,
        body.isAcceptableOrUnknown(data['body']!, _bodyMeta),
      );
    } else if (isInserting) {
      context.missing(_bodyMeta);
    }
    if (data.containsKey('meta')) {
      context.handle(
        _metaMeta,
        meta.isAcceptableOrUnknown(data['meta']!, _metaMeta),
      );
    }
    if (data.containsKey('icon_name')) {
      context.handle(
        _iconNameMeta,
        iconName.isAcceptableOrUnknown(data['icon_name']!, _iconNameMeta),
      );
    }
    if (data.containsKey('starts_at')) {
      context.handle(
        _startsAtMeta,
        startsAt.isAcceptableOrUnknown(data['starts_at']!, _startsAtMeta),
      );
    }
    if (data.containsKey('ends_at')) {
      context.handle(
        _endsAtMeta,
        endsAt.isAcceptableOrUnknown(data['ends_at']!, _endsAtMeta),
      );
    }
    if (data.containsKey('visibility')) {
      context.handle(
        _visibilityMeta,
        visibility.isAcceptableOrUnknown(data['visibility']!, _visibilityMeta),
      );
    } else if (isInserting) {
      context.missing(_visibilityMeta);
    }
    if (data.containsKey('status')) {
      context.handle(
        _statusMeta,
        status.isAcceptableOrUnknown(data['status']!, _statusMeta),
      );
    }
    if (data.containsKey('image_url')) {
      context.handle(
        _imageUrlMeta,
        imageUrl.isAcceptableOrUnknown(data['image_url']!, _imageUrlMeta),
      );
    }
    if (data.containsKey('sort')) {
      context.handle(
        _sortMeta,
        sort.isAcceptableOrUnknown(data['sort']!, _sortMeta),
      );
    }
    if (data.containsKey('cta_label')) {
      context.handle(
        _ctaLabelMeta,
        ctaLabel.isAcceptableOrUnknown(data['cta_label']!, _ctaLabelMeta),
      );
    }
    if (data.containsKey('cta_url')) {
      context.handle(
        _ctaUrlMeta,
        ctaUrl.isAcceptableOrUnknown(data['cta_url']!, _ctaUrlMeta),
      );
    }
    if (data.containsKey('registration_enabled')) {
      context.handle(
        _registrationEnabledMeta,
        registrationEnabled.isAcceptableOrUnknown(
          data['registration_enabled']!,
          _registrationEnabledMeta,
        ),
      );
    }
    if (data.containsKey('registration_capacity')) {
      context.handle(
        _registrationCapacityMeta,
        registrationCapacity.isAcceptableOrUnknown(
          data['registration_capacity']!,
          _registrationCapacityMeta,
        ),
      );
    }
    if (data.containsKey('registration_deadline')) {
      context.handle(
        _registrationDeadlineMeta,
        registrationDeadline.isAcceptableOrUnknown(
          data['registration_deadline']!,
          _registrationDeadlineMeta,
        ),
      );
    }
    if (data.containsKey('registration_allow_cancellation')) {
      context.handle(
        _registrationAllowCancellationMeta,
        registrationAllowCancellation.isAcceptableOrUnknown(
          data['registration_allow_cancellation']!,
          _registrationAllowCancellationMeta,
        ),
      );
    }
    if (data.containsKey('registration_max_party_size')) {
      context.handle(
        _registrationMaxPartySizeMeta,
        registrationMaxPartySize.isAcceptableOrUnknown(
          data['registration_max_party_size']!,
          _registrationMaxPartySizeMeta,
        ),
      );
    }
    if (data.containsKey('updated_at')) {
      context.handle(
        _updatedAtMeta,
        updatedAt.isAcceptableOrUnknown(data['updated_at']!, _updatedAtMeta),
      );
    } else if (isInserting) {
      context.missing(_updatedAtMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {id};
  @override
  LocalLifePost map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return LocalLifePost(
      id: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}id'],
      )!,
      type: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}type'],
      )!,
      title: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}title'],
      )!,
      body: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}body'],
      )!,
      meta: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}meta'],
      )!,
      iconName: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}icon_name'],
      )!,
      startsAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}starts_at'],
      ),
      endsAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}ends_at'],
      ),
      visibility: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}visibility'],
      )!,
      status: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}status'],
      )!,
      imageUrl: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}image_url'],
      ),
      sort: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}sort'],
      )!,
      ctaLabel: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}cta_label'],
      ),
      ctaUrl: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}cta_url'],
      ),
      registrationEnabled: attachedDatabase.typeMapping.read(
        DriftSqlType.bool,
        data['${effectivePrefix}registration_enabled'],
      )!,
      registrationCapacity: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}registration_capacity'],
      ),
      registrationDeadline: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}registration_deadline'],
      ),
      registrationAllowCancellation: attachedDatabase.typeMapping.read(
        DriftSqlType.bool,
        data['${effectivePrefix}registration_allow_cancellation'],
      )!,
      registrationMaxPartySize: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}registration_max_party_size'],
      )!,
      updatedAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}updated_at'],
      )!,
    );
  }

  @override
  $LocalLifePostsTable createAlias(String alias) {
    return $LocalLifePostsTable(attachedDatabase, alias);
  }
}

class LocalLifePost extends DataClass implements Insertable<LocalLifePost> {
  final String id;
  final String type;
  final String title;
  final String body;
  final String meta;
  final String iconName;
  final DateTime? startsAt;
  final DateTime? endsAt;
  final String visibility;
  final String status;
  final String? imageUrl;
  final int sort;
  final String? ctaLabel;
  final String? ctaUrl;
  final bool registrationEnabled;
  final int? registrationCapacity;
  final DateTime? registrationDeadline;
  final bool registrationAllowCancellation;
  final int registrationMaxPartySize;
  final DateTime updatedAt;
  const LocalLifePost({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.meta,
    required this.iconName,
    this.startsAt,
    this.endsAt,
    required this.visibility,
    required this.status,
    this.imageUrl,
    required this.sort,
    this.ctaLabel,
    this.ctaUrl,
    required this.registrationEnabled,
    this.registrationCapacity,
    this.registrationDeadline,
    required this.registrationAllowCancellation,
    required this.registrationMaxPartySize,
    required this.updatedAt,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['id'] = Variable<String>(id);
    map['type'] = Variable<String>(type);
    map['title'] = Variable<String>(title);
    map['body'] = Variable<String>(body);
    map['meta'] = Variable<String>(meta);
    map['icon_name'] = Variable<String>(iconName);
    if (!nullToAbsent || startsAt != null) {
      map['starts_at'] = Variable<DateTime>(startsAt);
    }
    if (!nullToAbsent || endsAt != null) {
      map['ends_at'] = Variable<DateTime>(endsAt);
    }
    map['visibility'] = Variable<String>(visibility);
    map['status'] = Variable<String>(status);
    if (!nullToAbsent || imageUrl != null) {
      map['image_url'] = Variable<String>(imageUrl);
    }
    map['sort'] = Variable<int>(sort);
    if (!nullToAbsent || ctaLabel != null) {
      map['cta_label'] = Variable<String>(ctaLabel);
    }
    if (!nullToAbsent || ctaUrl != null) {
      map['cta_url'] = Variable<String>(ctaUrl);
    }
    map['registration_enabled'] = Variable<bool>(registrationEnabled);
    if (!nullToAbsent || registrationCapacity != null) {
      map['registration_capacity'] = Variable<int>(registrationCapacity);
    }
    if (!nullToAbsent || registrationDeadline != null) {
      map['registration_deadline'] = Variable<DateTime>(registrationDeadline);
    }
    map['registration_allow_cancellation'] = Variable<bool>(
      registrationAllowCancellation,
    );
    map['registration_max_party_size'] = Variable<int>(
      registrationMaxPartySize,
    );
    map['updated_at'] = Variable<DateTime>(updatedAt);
    return map;
  }

  LocalLifePostsCompanion toCompanion(bool nullToAbsent) {
    return LocalLifePostsCompanion(
      id: Value(id),
      type: Value(type),
      title: Value(title),
      body: Value(body),
      meta: Value(meta),
      iconName: Value(iconName),
      startsAt: startsAt == null && nullToAbsent
          ? const Value.absent()
          : Value(startsAt),
      endsAt: endsAt == null && nullToAbsent
          ? const Value.absent()
          : Value(endsAt),
      visibility: Value(visibility),
      status: Value(status),
      imageUrl: imageUrl == null && nullToAbsent
          ? const Value.absent()
          : Value(imageUrl),
      sort: Value(sort),
      ctaLabel: ctaLabel == null && nullToAbsent
          ? const Value.absent()
          : Value(ctaLabel),
      ctaUrl: ctaUrl == null && nullToAbsent
          ? const Value.absent()
          : Value(ctaUrl),
      registrationEnabled: Value(registrationEnabled),
      registrationCapacity: registrationCapacity == null && nullToAbsent
          ? const Value.absent()
          : Value(registrationCapacity),
      registrationDeadline: registrationDeadline == null && nullToAbsent
          ? const Value.absent()
          : Value(registrationDeadline),
      registrationAllowCancellation: Value(registrationAllowCancellation),
      registrationMaxPartySize: Value(registrationMaxPartySize),
      updatedAt: Value(updatedAt),
    );
  }

  factory LocalLifePost.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return LocalLifePost(
      id: serializer.fromJson<String>(json['id']),
      type: serializer.fromJson<String>(json['type']),
      title: serializer.fromJson<String>(json['title']),
      body: serializer.fromJson<String>(json['body']),
      meta: serializer.fromJson<String>(json['meta']),
      iconName: serializer.fromJson<String>(json['iconName']),
      startsAt: serializer.fromJson<DateTime?>(json['startsAt']),
      endsAt: serializer.fromJson<DateTime?>(json['endsAt']),
      visibility: serializer.fromJson<String>(json['visibility']),
      status: serializer.fromJson<String>(json['status']),
      imageUrl: serializer.fromJson<String?>(json['imageUrl']),
      sort: serializer.fromJson<int>(json['sort']),
      ctaLabel: serializer.fromJson<String?>(json['ctaLabel']),
      ctaUrl: serializer.fromJson<String?>(json['ctaUrl']),
      registrationEnabled: serializer.fromJson<bool>(
        json['registrationEnabled'],
      ),
      registrationCapacity: serializer.fromJson<int?>(
        json['registrationCapacity'],
      ),
      registrationDeadline: serializer.fromJson<DateTime?>(
        json['registrationDeadline'],
      ),
      registrationAllowCancellation: serializer.fromJson<bool>(
        json['registrationAllowCancellation'],
      ),
      registrationMaxPartySize: serializer.fromJson<int>(
        json['registrationMaxPartySize'],
      ),
      updatedAt: serializer.fromJson<DateTime>(json['updatedAt']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'id': serializer.toJson<String>(id),
      'type': serializer.toJson<String>(type),
      'title': serializer.toJson<String>(title),
      'body': serializer.toJson<String>(body),
      'meta': serializer.toJson<String>(meta),
      'iconName': serializer.toJson<String>(iconName),
      'startsAt': serializer.toJson<DateTime?>(startsAt),
      'endsAt': serializer.toJson<DateTime?>(endsAt),
      'visibility': serializer.toJson<String>(visibility),
      'status': serializer.toJson<String>(status),
      'imageUrl': serializer.toJson<String?>(imageUrl),
      'sort': serializer.toJson<int>(sort),
      'ctaLabel': serializer.toJson<String?>(ctaLabel),
      'ctaUrl': serializer.toJson<String?>(ctaUrl),
      'registrationEnabled': serializer.toJson<bool>(registrationEnabled),
      'registrationCapacity': serializer.toJson<int?>(registrationCapacity),
      'registrationDeadline': serializer.toJson<DateTime?>(
        registrationDeadline,
      ),
      'registrationAllowCancellation': serializer.toJson<bool>(
        registrationAllowCancellation,
      ),
      'registrationMaxPartySize': serializer.toJson<int>(
        registrationMaxPartySize,
      ),
      'updatedAt': serializer.toJson<DateTime>(updatedAt),
    };
  }

  LocalLifePost copyWith({
    String? id,
    String? type,
    String? title,
    String? body,
    String? meta,
    String? iconName,
    Value<DateTime?> startsAt = const Value.absent(),
    Value<DateTime?> endsAt = const Value.absent(),
    String? visibility,
    String? status,
    Value<String?> imageUrl = const Value.absent(),
    int? sort,
    Value<String?> ctaLabel = const Value.absent(),
    Value<String?> ctaUrl = const Value.absent(),
    bool? registrationEnabled,
    Value<int?> registrationCapacity = const Value.absent(),
    Value<DateTime?> registrationDeadline = const Value.absent(),
    bool? registrationAllowCancellation,
    int? registrationMaxPartySize,
    DateTime? updatedAt,
  }) => LocalLifePost(
    id: id ?? this.id,
    type: type ?? this.type,
    title: title ?? this.title,
    body: body ?? this.body,
    meta: meta ?? this.meta,
    iconName: iconName ?? this.iconName,
    startsAt: startsAt.present ? startsAt.value : this.startsAt,
    endsAt: endsAt.present ? endsAt.value : this.endsAt,
    visibility: visibility ?? this.visibility,
    status: status ?? this.status,
    imageUrl: imageUrl.present ? imageUrl.value : this.imageUrl,
    sort: sort ?? this.sort,
    ctaLabel: ctaLabel.present ? ctaLabel.value : this.ctaLabel,
    ctaUrl: ctaUrl.present ? ctaUrl.value : this.ctaUrl,
    registrationEnabled: registrationEnabled ?? this.registrationEnabled,
    registrationCapacity: registrationCapacity.present
        ? registrationCapacity.value
        : this.registrationCapacity,
    registrationDeadline: registrationDeadline.present
        ? registrationDeadline.value
        : this.registrationDeadline,
    registrationAllowCancellation:
        registrationAllowCancellation ?? this.registrationAllowCancellation,
    registrationMaxPartySize:
        registrationMaxPartySize ?? this.registrationMaxPartySize,
    updatedAt: updatedAt ?? this.updatedAt,
  );
  LocalLifePost copyWithCompanion(LocalLifePostsCompanion data) {
    return LocalLifePost(
      id: data.id.present ? data.id.value : this.id,
      type: data.type.present ? data.type.value : this.type,
      title: data.title.present ? data.title.value : this.title,
      body: data.body.present ? data.body.value : this.body,
      meta: data.meta.present ? data.meta.value : this.meta,
      iconName: data.iconName.present ? data.iconName.value : this.iconName,
      startsAt: data.startsAt.present ? data.startsAt.value : this.startsAt,
      endsAt: data.endsAt.present ? data.endsAt.value : this.endsAt,
      visibility: data.visibility.present
          ? data.visibility.value
          : this.visibility,
      status: data.status.present ? data.status.value : this.status,
      imageUrl: data.imageUrl.present ? data.imageUrl.value : this.imageUrl,
      sort: data.sort.present ? data.sort.value : this.sort,
      ctaLabel: data.ctaLabel.present ? data.ctaLabel.value : this.ctaLabel,
      ctaUrl: data.ctaUrl.present ? data.ctaUrl.value : this.ctaUrl,
      registrationEnabled: data.registrationEnabled.present
          ? data.registrationEnabled.value
          : this.registrationEnabled,
      registrationCapacity: data.registrationCapacity.present
          ? data.registrationCapacity.value
          : this.registrationCapacity,
      registrationDeadline: data.registrationDeadline.present
          ? data.registrationDeadline.value
          : this.registrationDeadline,
      registrationAllowCancellation: data.registrationAllowCancellation.present
          ? data.registrationAllowCancellation.value
          : this.registrationAllowCancellation,
      registrationMaxPartySize: data.registrationMaxPartySize.present
          ? data.registrationMaxPartySize.value
          : this.registrationMaxPartySize,
      updatedAt: data.updatedAt.present ? data.updatedAt.value : this.updatedAt,
    );
  }

  @override
  String toString() {
    return (StringBuffer('LocalLifePost(')
          ..write('id: $id, ')
          ..write('type: $type, ')
          ..write('title: $title, ')
          ..write('body: $body, ')
          ..write('meta: $meta, ')
          ..write('iconName: $iconName, ')
          ..write('startsAt: $startsAt, ')
          ..write('endsAt: $endsAt, ')
          ..write('visibility: $visibility, ')
          ..write('status: $status, ')
          ..write('imageUrl: $imageUrl, ')
          ..write('sort: $sort, ')
          ..write('ctaLabel: $ctaLabel, ')
          ..write('ctaUrl: $ctaUrl, ')
          ..write('registrationEnabled: $registrationEnabled, ')
          ..write('registrationCapacity: $registrationCapacity, ')
          ..write('registrationDeadline: $registrationDeadline, ')
          ..write(
            'registrationAllowCancellation: $registrationAllowCancellation, ',
          )
          ..write('registrationMaxPartySize: $registrationMaxPartySize, ')
          ..write('updatedAt: $updatedAt')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode => Object.hash(
    id,
    type,
    title,
    body,
    meta,
    iconName,
    startsAt,
    endsAt,
    visibility,
    status,
    imageUrl,
    sort,
    ctaLabel,
    ctaUrl,
    registrationEnabled,
    registrationCapacity,
    registrationDeadline,
    registrationAllowCancellation,
    registrationMaxPartySize,
    updatedAt,
  );
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is LocalLifePost &&
          other.id == this.id &&
          other.type == this.type &&
          other.title == this.title &&
          other.body == this.body &&
          other.meta == this.meta &&
          other.iconName == this.iconName &&
          other.startsAt == this.startsAt &&
          other.endsAt == this.endsAt &&
          other.visibility == this.visibility &&
          other.status == this.status &&
          other.imageUrl == this.imageUrl &&
          other.sort == this.sort &&
          other.ctaLabel == this.ctaLabel &&
          other.ctaUrl == this.ctaUrl &&
          other.registrationEnabled == this.registrationEnabled &&
          other.registrationCapacity == this.registrationCapacity &&
          other.registrationDeadline == this.registrationDeadline &&
          other.registrationAllowCancellation ==
              this.registrationAllowCancellation &&
          other.registrationMaxPartySize == this.registrationMaxPartySize &&
          other.updatedAt == this.updatedAt);
}

class LocalLifePostsCompanion extends UpdateCompanion<LocalLifePost> {
  final Value<String> id;
  final Value<String> type;
  final Value<String> title;
  final Value<String> body;
  final Value<String> meta;
  final Value<String> iconName;
  final Value<DateTime?> startsAt;
  final Value<DateTime?> endsAt;
  final Value<String> visibility;
  final Value<String> status;
  final Value<String?> imageUrl;
  final Value<int> sort;
  final Value<String?> ctaLabel;
  final Value<String?> ctaUrl;
  final Value<bool> registrationEnabled;
  final Value<int?> registrationCapacity;
  final Value<DateTime?> registrationDeadline;
  final Value<bool> registrationAllowCancellation;
  final Value<int> registrationMaxPartySize;
  final Value<DateTime> updatedAt;
  final Value<int> rowid;
  const LocalLifePostsCompanion({
    this.id = const Value.absent(),
    this.type = const Value.absent(),
    this.title = const Value.absent(),
    this.body = const Value.absent(),
    this.meta = const Value.absent(),
    this.iconName = const Value.absent(),
    this.startsAt = const Value.absent(),
    this.endsAt = const Value.absent(),
    this.visibility = const Value.absent(),
    this.status = const Value.absent(),
    this.imageUrl = const Value.absent(),
    this.sort = const Value.absent(),
    this.ctaLabel = const Value.absent(),
    this.ctaUrl = const Value.absent(),
    this.registrationEnabled = const Value.absent(),
    this.registrationCapacity = const Value.absent(),
    this.registrationDeadline = const Value.absent(),
    this.registrationAllowCancellation = const Value.absent(),
    this.registrationMaxPartySize = const Value.absent(),
    this.updatedAt = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  LocalLifePostsCompanion.insert({
    required String id,
    required String type,
    required String title,
    required String body,
    this.meta = const Value.absent(),
    this.iconName = const Value.absent(),
    this.startsAt = const Value.absent(),
    this.endsAt = const Value.absent(),
    required String visibility,
    this.status = const Value.absent(),
    this.imageUrl = const Value.absent(),
    this.sort = const Value.absent(),
    this.ctaLabel = const Value.absent(),
    this.ctaUrl = const Value.absent(),
    this.registrationEnabled = const Value.absent(),
    this.registrationCapacity = const Value.absent(),
    this.registrationDeadline = const Value.absent(),
    this.registrationAllowCancellation = const Value.absent(),
    this.registrationMaxPartySize = const Value.absent(),
    required DateTime updatedAt,
    this.rowid = const Value.absent(),
  }) : id = Value(id),
       type = Value(type),
       title = Value(title),
       body = Value(body),
       visibility = Value(visibility),
       updatedAt = Value(updatedAt);
  static Insertable<LocalLifePost> custom({
    Expression<String>? id,
    Expression<String>? type,
    Expression<String>? title,
    Expression<String>? body,
    Expression<String>? meta,
    Expression<String>? iconName,
    Expression<DateTime>? startsAt,
    Expression<DateTime>? endsAt,
    Expression<String>? visibility,
    Expression<String>? status,
    Expression<String>? imageUrl,
    Expression<int>? sort,
    Expression<String>? ctaLabel,
    Expression<String>? ctaUrl,
    Expression<bool>? registrationEnabled,
    Expression<int>? registrationCapacity,
    Expression<DateTime>? registrationDeadline,
    Expression<bool>? registrationAllowCancellation,
    Expression<int>? registrationMaxPartySize,
    Expression<DateTime>? updatedAt,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (id != null) 'id': id,
      if (type != null) 'type': type,
      if (title != null) 'title': title,
      if (body != null) 'body': body,
      if (meta != null) 'meta': meta,
      if (iconName != null) 'icon_name': iconName,
      if (startsAt != null) 'starts_at': startsAt,
      if (endsAt != null) 'ends_at': endsAt,
      if (visibility != null) 'visibility': visibility,
      if (status != null) 'status': status,
      if (imageUrl != null) 'image_url': imageUrl,
      if (sort != null) 'sort': sort,
      if (ctaLabel != null) 'cta_label': ctaLabel,
      if (ctaUrl != null) 'cta_url': ctaUrl,
      if (registrationEnabled != null)
        'registration_enabled': registrationEnabled,
      if (registrationCapacity != null)
        'registration_capacity': registrationCapacity,
      if (registrationDeadline != null)
        'registration_deadline': registrationDeadline,
      if (registrationAllowCancellation != null)
        'registration_allow_cancellation': registrationAllowCancellation,
      if (registrationMaxPartySize != null)
        'registration_max_party_size': registrationMaxPartySize,
      if (updatedAt != null) 'updated_at': updatedAt,
      if (rowid != null) 'rowid': rowid,
    });
  }

  LocalLifePostsCompanion copyWith({
    Value<String>? id,
    Value<String>? type,
    Value<String>? title,
    Value<String>? body,
    Value<String>? meta,
    Value<String>? iconName,
    Value<DateTime?>? startsAt,
    Value<DateTime?>? endsAt,
    Value<String>? visibility,
    Value<String>? status,
    Value<String?>? imageUrl,
    Value<int>? sort,
    Value<String?>? ctaLabel,
    Value<String?>? ctaUrl,
    Value<bool>? registrationEnabled,
    Value<int?>? registrationCapacity,
    Value<DateTime?>? registrationDeadline,
    Value<bool>? registrationAllowCancellation,
    Value<int>? registrationMaxPartySize,
    Value<DateTime>? updatedAt,
    Value<int>? rowid,
  }) {
    return LocalLifePostsCompanion(
      id: id ?? this.id,
      type: type ?? this.type,
      title: title ?? this.title,
      body: body ?? this.body,
      meta: meta ?? this.meta,
      iconName: iconName ?? this.iconName,
      startsAt: startsAt ?? this.startsAt,
      endsAt: endsAt ?? this.endsAt,
      visibility: visibility ?? this.visibility,
      status: status ?? this.status,
      imageUrl: imageUrl ?? this.imageUrl,
      sort: sort ?? this.sort,
      ctaLabel: ctaLabel ?? this.ctaLabel,
      ctaUrl: ctaUrl ?? this.ctaUrl,
      registrationEnabled: registrationEnabled ?? this.registrationEnabled,
      registrationCapacity: registrationCapacity ?? this.registrationCapacity,
      registrationDeadline: registrationDeadline ?? this.registrationDeadline,
      registrationAllowCancellation:
          registrationAllowCancellation ?? this.registrationAllowCancellation,
      registrationMaxPartySize:
          registrationMaxPartySize ?? this.registrationMaxPartySize,
      updatedAt: updatedAt ?? this.updatedAt,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (id.present) {
      map['id'] = Variable<String>(id.value);
    }
    if (type.present) {
      map['type'] = Variable<String>(type.value);
    }
    if (title.present) {
      map['title'] = Variable<String>(title.value);
    }
    if (body.present) {
      map['body'] = Variable<String>(body.value);
    }
    if (meta.present) {
      map['meta'] = Variable<String>(meta.value);
    }
    if (iconName.present) {
      map['icon_name'] = Variable<String>(iconName.value);
    }
    if (startsAt.present) {
      map['starts_at'] = Variable<DateTime>(startsAt.value);
    }
    if (endsAt.present) {
      map['ends_at'] = Variable<DateTime>(endsAt.value);
    }
    if (visibility.present) {
      map['visibility'] = Variable<String>(visibility.value);
    }
    if (status.present) {
      map['status'] = Variable<String>(status.value);
    }
    if (imageUrl.present) {
      map['image_url'] = Variable<String>(imageUrl.value);
    }
    if (sort.present) {
      map['sort'] = Variable<int>(sort.value);
    }
    if (ctaLabel.present) {
      map['cta_label'] = Variable<String>(ctaLabel.value);
    }
    if (ctaUrl.present) {
      map['cta_url'] = Variable<String>(ctaUrl.value);
    }
    if (registrationEnabled.present) {
      map['registration_enabled'] = Variable<bool>(registrationEnabled.value);
    }
    if (registrationCapacity.present) {
      map['registration_capacity'] = Variable<int>(registrationCapacity.value);
    }
    if (registrationDeadline.present) {
      map['registration_deadline'] = Variable<DateTime>(
        registrationDeadline.value,
      );
    }
    if (registrationAllowCancellation.present) {
      map['registration_allow_cancellation'] = Variable<bool>(
        registrationAllowCancellation.value,
      );
    }
    if (registrationMaxPartySize.present) {
      map['registration_max_party_size'] = Variable<int>(
        registrationMaxPartySize.value,
      );
    }
    if (updatedAt.present) {
      map['updated_at'] = Variable<DateTime>(updatedAt.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('LocalLifePostsCompanion(')
          ..write('id: $id, ')
          ..write('type: $type, ')
          ..write('title: $title, ')
          ..write('body: $body, ')
          ..write('meta: $meta, ')
          ..write('iconName: $iconName, ')
          ..write('startsAt: $startsAt, ')
          ..write('endsAt: $endsAt, ')
          ..write('visibility: $visibility, ')
          ..write('status: $status, ')
          ..write('imageUrl: $imageUrl, ')
          ..write('sort: $sort, ')
          ..write('ctaLabel: $ctaLabel, ')
          ..write('ctaUrl: $ctaUrl, ')
          ..write('registrationEnabled: $registrationEnabled, ')
          ..write('registrationCapacity: $registrationCapacity, ')
          ..write('registrationDeadline: $registrationDeadline, ')
          ..write(
            'registrationAllowCancellation: $registrationAllowCancellation, ',
          )
          ..write('registrationMaxPartySize: $registrationMaxPartySize, ')
          ..write('updatedAt: $updatedAt, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $ReadingProgressTable extends ReadingProgress
    with TableInfo<$ReadingProgressTable, ReadingProgressData> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $ReadingProgressTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _accountKeyMeta = const VerificationMeta(
    'accountKey',
  );
  @override
  late final GeneratedColumn<String> accountKey = GeneratedColumn<String>(
    'account_key',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _bookIdMeta = const VerificationMeta('bookId');
  @override
  late final GeneratedColumn<String> bookId = GeneratedColumn<String>(
    'book_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _chapterMeta = const VerificationMeta(
    'chapter',
  );
  @override
  late final GeneratedColumn<int> chapter = GeneratedColumn<int>(
    'chapter',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _verseIdMeta = const VerificationMeta(
    'verseId',
  );
  @override
  late final GeneratedColumn<String> verseId = GeneratedColumn<String>(
    'verse_id',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _updatedAtMeta = const VerificationMeta(
    'updatedAt',
  );
  @override
  late final GeneratedColumn<DateTime> updatedAt = GeneratedColumn<DateTime>(
    'updated_at',
    aliasedName,
    false,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [
    accountKey,
    bookId,
    chapter,
    verseId,
    updatedAt,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'reading_progress';
  @override
  VerificationContext validateIntegrity(
    Insertable<ReadingProgressData> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('account_key')) {
      context.handle(
        _accountKeyMeta,
        accountKey.isAcceptableOrUnknown(data['account_key']!, _accountKeyMeta),
      );
    } else if (isInserting) {
      context.missing(_accountKeyMeta);
    }
    if (data.containsKey('book_id')) {
      context.handle(
        _bookIdMeta,
        bookId.isAcceptableOrUnknown(data['book_id']!, _bookIdMeta),
      );
    } else if (isInserting) {
      context.missing(_bookIdMeta);
    }
    if (data.containsKey('chapter')) {
      context.handle(
        _chapterMeta,
        chapter.isAcceptableOrUnknown(data['chapter']!, _chapterMeta),
      );
    } else if (isInserting) {
      context.missing(_chapterMeta);
    }
    if (data.containsKey('verse_id')) {
      context.handle(
        _verseIdMeta,
        verseId.isAcceptableOrUnknown(data['verse_id']!, _verseIdMeta),
      );
    }
    if (data.containsKey('updated_at')) {
      context.handle(
        _updatedAtMeta,
        updatedAt.isAcceptableOrUnknown(data['updated_at']!, _updatedAtMeta),
      );
    } else if (isInserting) {
      context.missing(_updatedAtMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {accountKey};
  @override
  ReadingProgressData map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return ReadingProgressData(
      accountKey: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}account_key'],
      )!,
      bookId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}book_id'],
      )!,
      chapter: attachedDatabase.typeMapping.read(
        DriftSqlType.int,
        data['${effectivePrefix}chapter'],
      )!,
      verseId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}verse_id'],
      ),
      updatedAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}updated_at'],
      )!,
    );
  }

  @override
  $ReadingProgressTable createAlias(String alias) {
    return $ReadingProgressTable(attachedDatabase, alias);
  }
}

class ReadingProgressData extends DataClass
    implements Insertable<ReadingProgressData> {
  final String accountKey;
  final String bookId;
  final int chapter;
  final String? verseId;
  final DateTime updatedAt;
  const ReadingProgressData({
    required this.accountKey,
    required this.bookId,
    required this.chapter,
    this.verseId,
    required this.updatedAt,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['account_key'] = Variable<String>(accountKey);
    map['book_id'] = Variable<String>(bookId);
    map['chapter'] = Variable<int>(chapter);
    if (!nullToAbsent || verseId != null) {
      map['verse_id'] = Variable<String>(verseId);
    }
    map['updated_at'] = Variable<DateTime>(updatedAt);
    return map;
  }

  ReadingProgressCompanion toCompanion(bool nullToAbsent) {
    return ReadingProgressCompanion(
      accountKey: Value(accountKey),
      bookId: Value(bookId),
      chapter: Value(chapter),
      verseId: verseId == null && nullToAbsent
          ? const Value.absent()
          : Value(verseId),
      updatedAt: Value(updatedAt),
    );
  }

  factory ReadingProgressData.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return ReadingProgressData(
      accountKey: serializer.fromJson<String>(json['accountKey']),
      bookId: serializer.fromJson<String>(json['bookId']),
      chapter: serializer.fromJson<int>(json['chapter']),
      verseId: serializer.fromJson<String?>(json['verseId']),
      updatedAt: serializer.fromJson<DateTime>(json['updatedAt']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'accountKey': serializer.toJson<String>(accountKey),
      'bookId': serializer.toJson<String>(bookId),
      'chapter': serializer.toJson<int>(chapter),
      'verseId': serializer.toJson<String?>(verseId),
      'updatedAt': serializer.toJson<DateTime>(updatedAt),
    };
  }

  ReadingProgressData copyWith({
    String? accountKey,
    String? bookId,
    int? chapter,
    Value<String?> verseId = const Value.absent(),
    DateTime? updatedAt,
  }) => ReadingProgressData(
    accountKey: accountKey ?? this.accountKey,
    bookId: bookId ?? this.bookId,
    chapter: chapter ?? this.chapter,
    verseId: verseId.present ? verseId.value : this.verseId,
    updatedAt: updatedAt ?? this.updatedAt,
  );
  ReadingProgressData copyWithCompanion(ReadingProgressCompanion data) {
    return ReadingProgressData(
      accountKey: data.accountKey.present
          ? data.accountKey.value
          : this.accountKey,
      bookId: data.bookId.present ? data.bookId.value : this.bookId,
      chapter: data.chapter.present ? data.chapter.value : this.chapter,
      verseId: data.verseId.present ? data.verseId.value : this.verseId,
      updatedAt: data.updatedAt.present ? data.updatedAt.value : this.updatedAt,
    );
  }

  @override
  String toString() {
    return (StringBuffer('ReadingProgressData(')
          ..write('accountKey: $accountKey, ')
          ..write('bookId: $bookId, ')
          ..write('chapter: $chapter, ')
          ..write('verseId: $verseId, ')
          ..write('updatedAt: $updatedAt')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode =>
      Object.hash(accountKey, bookId, chapter, verseId, updatedAt);
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is ReadingProgressData &&
          other.accountKey == this.accountKey &&
          other.bookId == this.bookId &&
          other.chapter == this.chapter &&
          other.verseId == this.verseId &&
          other.updatedAt == this.updatedAt);
}

class ReadingProgressCompanion extends UpdateCompanion<ReadingProgressData> {
  final Value<String> accountKey;
  final Value<String> bookId;
  final Value<int> chapter;
  final Value<String?> verseId;
  final Value<DateTime> updatedAt;
  final Value<int> rowid;
  const ReadingProgressCompanion({
    this.accountKey = const Value.absent(),
    this.bookId = const Value.absent(),
    this.chapter = const Value.absent(),
    this.verseId = const Value.absent(),
    this.updatedAt = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  ReadingProgressCompanion.insert({
    required String accountKey,
    required String bookId,
    required int chapter,
    this.verseId = const Value.absent(),
    required DateTime updatedAt,
    this.rowid = const Value.absent(),
  }) : accountKey = Value(accountKey),
       bookId = Value(bookId),
       chapter = Value(chapter),
       updatedAt = Value(updatedAt);
  static Insertable<ReadingProgressData> custom({
    Expression<String>? accountKey,
    Expression<String>? bookId,
    Expression<int>? chapter,
    Expression<String>? verseId,
    Expression<DateTime>? updatedAt,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (accountKey != null) 'account_key': accountKey,
      if (bookId != null) 'book_id': bookId,
      if (chapter != null) 'chapter': chapter,
      if (verseId != null) 'verse_id': verseId,
      if (updatedAt != null) 'updated_at': updatedAt,
      if (rowid != null) 'rowid': rowid,
    });
  }

  ReadingProgressCompanion copyWith({
    Value<String>? accountKey,
    Value<String>? bookId,
    Value<int>? chapter,
    Value<String?>? verseId,
    Value<DateTime>? updatedAt,
    Value<int>? rowid,
  }) {
    return ReadingProgressCompanion(
      accountKey: accountKey ?? this.accountKey,
      bookId: bookId ?? this.bookId,
      chapter: chapter ?? this.chapter,
      verseId: verseId ?? this.verseId,
      updatedAt: updatedAt ?? this.updatedAt,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (accountKey.present) {
      map['account_key'] = Variable<String>(accountKey.value);
    }
    if (bookId.present) {
      map['book_id'] = Variable<String>(bookId.value);
    }
    if (chapter.present) {
      map['chapter'] = Variable<int>(chapter.value);
    }
    if (verseId.present) {
      map['verse_id'] = Variable<String>(verseId.value);
    }
    if (updatedAt.present) {
      map['updated_at'] = Variable<DateTime>(updatedAt.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('ReadingProgressCompanion(')
          ..write('accountKey: $accountKey, ')
          ..write('bookId: $bookId, ')
          ..write('chapter: $chapter, ')
          ..write('verseId: $verseId, ')
          ..write('updatedAt: $updatedAt, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $StudyNotesTable extends StudyNotes
    with TableInfo<$StudyNotesTable, StudyNote> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $StudyNotesTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _accountKeyMeta = const VerificationMeta(
    'accountKey',
  );
  @override
  late final GeneratedColumn<String> accountKey = GeneratedColumn<String>(
    'account_key',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _verseIdMeta = const VerificationMeta(
    'verseId',
  );
  @override
  late final GeneratedColumn<String> verseId = GeneratedColumn<String>(
    'verse_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _noteTextMeta = const VerificationMeta(
    'noteText',
  );
  @override
  late final GeneratedColumn<String> noteText = GeneratedColumn<String>(
    'note_text',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _highlightColorMeta = const VerificationMeta(
    'highlightColor',
  );
  @override
  late final GeneratedColumn<String> highlightColor = GeneratedColumn<String>(
    'highlight_color',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _updatedAtMeta = const VerificationMeta(
    'updatedAt',
  );
  @override
  late final GeneratedColumn<DateTime> updatedAt = GeneratedColumn<DateTime>(
    'updated_at',
    aliasedName,
    false,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [
    accountKey,
    verseId,
    noteText,
    highlightColor,
    updatedAt,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'study_notes';
  @override
  VerificationContext validateIntegrity(
    Insertable<StudyNote> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('account_key')) {
      context.handle(
        _accountKeyMeta,
        accountKey.isAcceptableOrUnknown(data['account_key']!, _accountKeyMeta),
      );
    } else if (isInserting) {
      context.missing(_accountKeyMeta);
    }
    if (data.containsKey('verse_id')) {
      context.handle(
        _verseIdMeta,
        verseId.isAcceptableOrUnknown(data['verse_id']!, _verseIdMeta),
      );
    } else if (isInserting) {
      context.missing(_verseIdMeta);
    }
    if (data.containsKey('note_text')) {
      context.handle(
        _noteTextMeta,
        noteText.isAcceptableOrUnknown(data['note_text']!, _noteTextMeta),
      );
    } else if (isInserting) {
      context.missing(_noteTextMeta);
    }
    if (data.containsKey('highlight_color')) {
      context.handle(
        _highlightColorMeta,
        highlightColor.isAcceptableOrUnknown(
          data['highlight_color']!,
          _highlightColorMeta,
        ),
      );
    }
    if (data.containsKey('updated_at')) {
      context.handle(
        _updatedAtMeta,
        updatedAt.isAcceptableOrUnknown(data['updated_at']!, _updatedAtMeta),
      );
    } else if (isInserting) {
      context.missing(_updatedAtMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {accountKey, verseId};
  @override
  StudyNote map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return StudyNote(
      accountKey: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}account_key'],
      )!,
      verseId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}verse_id'],
      )!,
      noteText: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}note_text'],
      )!,
      highlightColor: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}highlight_color'],
      ),
      updatedAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}updated_at'],
      )!,
    );
  }

  @override
  $StudyNotesTable createAlias(String alias) {
    return $StudyNotesTable(attachedDatabase, alias);
  }
}

class StudyNote extends DataClass implements Insertable<StudyNote> {
  final String accountKey;
  final String verseId;
  final String noteText;
  final String? highlightColor;
  final DateTime updatedAt;
  const StudyNote({
    required this.accountKey,
    required this.verseId,
    required this.noteText,
    this.highlightColor,
    required this.updatedAt,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['account_key'] = Variable<String>(accountKey);
    map['verse_id'] = Variable<String>(verseId);
    map['note_text'] = Variable<String>(noteText);
    if (!nullToAbsent || highlightColor != null) {
      map['highlight_color'] = Variable<String>(highlightColor);
    }
    map['updated_at'] = Variable<DateTime>(updatedAt);
    return map;
  }

  StudyNotesCompanion toCompanion(bool nullToAbsent) {
    return StudyNotesCompanion(
      accountKey: Value(accountKey),
      verseId: Value(verseId),
      noteText: Value(noteText),
      highlightColor: highlightColor == null && nullToAbsent
          ? const Value.absent()
          : Value(highlightColor),
      updatedAt: Value(updatedAt),
    );
  }

  factory StudyNote.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return StudyNote(
      accountKey: serializer.fromJson<String>(json['accountKey']),
      verseId: serializer.fromJson<String>(json['verseId']),
      noteText: serializer.fromJson<String>(json['noteText']),
      highlightColor: serializer.fromJson<String?>(json['highlightColor']),
      updatedAt: serializer.fromJson<DateTime>(json['updatedAt']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'accountKey': serializer.toJson<String>(accountKey),
      'verseId': serializer.toJson<String>(verseId),
      'noteText': serializer.toJson<String>(noteText),
      'highlightColor': serializer.toJson<String?>(highlightColor),
      'updatedAt': serializer.toJson<DateTime>(updatedAt),
    };
  }

  StudyNote copyWith({
    String? accountKey,
    String? verseId,
    String? noteText,
    Value<String?> highlightColor = const Value.absent(),
    DateTime? updatedAt,
  }) => StudyNote(
    accountKey: accountKey ?? this.accountKey,
    verseId: verseId ?? this.verseId,
    noteText: noteText ?? this.noteText,
    highlightColor: highlightColor.present
        ? highlightColor.value
        : this.highlightColor,
    updatedAt: updatedAt ?? this.updatedAt,
  );
  StudyNote copyWithCompanion(StudyNotesCompanion data) {
    return StudyNote(
      accountKey: data.accountKey.present
          ? data.accountKey.value
          : this.accountKey,
      verseId: data.verseId.present ? data.verseId.value : this.verseId,
      noteText: data.noteText.present ? data.noteText.value : this.noteText,
      highlightColor: data.highlightColor.present
          ? data.highlightColor.value
          : this.highlightColor,
      updatedAt: data.updatedAt.present ? data.updatedAt.value : this.updatedAt,
    );
  }

  @override
  String toString() {
    return (StringBuffer('StudyNote(')
          ..write('accountKey: $accountKey, ')
          ..write('verseId: $verseId, ')
          ..write('noteText: $noteText, ')
          ..write('highlightColor: $highlightColor, ')
          ..write('updatedAt: $updatedAt')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode =>
      Object.hash(accountKey, verseId, noteText, highlightColor, updatedAt);
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is StudyNote &&
          other.accountKey == this.accountKey &&
          other.verseId == this.verseId &&
          other.noteText == this.noteText &&
          other.highlightColor == this.highlightColor &&
          other.updatedAt == this.updatedAt);
}

class StudyNotesCompanion extends UpdateCompanion<StudyNote> {
  final Value<String> accountKey;
  final Value<String> verseId;
  final Value<String> noteText;
  final Value<String?> highlightColor;
  final Value<DateTime> updatedAt;
  final Value<int> rowid;
  const StudyNotesCompanion({
    this.accountKey = const Value.absent(),
    this.verseId = const Value.absent(),
    this.noteText = const Value.absent(),
    this.highlightColor = const Value.absent(),
    this.updatedAt = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  StudyNotesCompanion.insert({
    required String accountKey,
    required String verseId,
    required String noteText,
    this.highlightColor = const Value.absent(),
    required DateTime updatedAt,
    this.rowid = const Value.absent(),
  }) : accountKey = Value(accountKey),
       verseId = Value(verseId),
       noteText = Value(noteText),
       updatedAt = Value(updatedAt);
  static Insertable<StudyNote> custom({
    Expression<String>? accountKey,
    Expression<String>? verseId,
    Expression<String>? noteText,
    Expression<String>? highlightColor,
    Expression<DateTime>? updatedAt,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (accountKey != null) 'account_key': accountKey,
      if (verseId != null) 'verse_id': verseId,
      if (noteText != null) 'note_text': noteText,
      if (highlightColor != null) 'highlight_color': highlightColor,
      if (updatedAt != null) 'updated_at': updatedAt,
      if (rowid != null) 'rowid': rowid,
    });
  }

  StudyNotesCompanion copyWith({
    Value<String>? accountKey,
    Value<String>? verseId,
    Value<String>? noteText,
    Value<String?>? highlightColor,
    Value<DateTime>? updatedAt,
    Value<int>? rowid,
  }) {
    return StudyNotesCompanion(
      accountKey: accountKey ?? this.accountKey,
      verseId: verseId ?? this.verseId,
      noteText: noteText ?? this.noteText,
      highlightColor: highlightColor ?? this.highlightColor,
      updatedAt: updatedAt ?? this.updatedAt,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (accountKey.present) {
      map['account_key'] = Variable<String>(accountKey.value);
    }
    if (verseId.present) {
      map['verse_id'] = Variable<String>(verseId.value);
    }
    if (noteText.present) {
      map['note_text'] = Variable<String>(noteText.value);
    }
    if (highlightColor.present) {
      map['highlight_color'] = Variable<String>(highlightColor.value);
    }
    if (updatedAt.present) {
      map['updated_at'] = Variable<DateTime>(updatedAt.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('StudyNotesCompanion(')
          ..write('accountKey: $accountKey, ')
          ..write('verseId: $verseId, ')
          ..write('noteText: $noteText, ')
          ..write('highlightColor: $highlightColor, ')
          ..write('updatedAt: $updatedAt, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

class $StudyBookmarksTable extends StudyBookmarks
    with TableInfo<$StudyBookmarksTable, StudyBookmark> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $StudyBookmarksTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _accountKeyMeta = const VerificationMeta(
    'accountKey',
  );
  @override
  late final GeneratedColumn<String> accountKey = GeneratedColumn<String>(
    'account_key',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _verseIdMeta = const VerificationMeta(
    'verseId',
  );
  @override
  late final GeneratedColumn<String> verseId = GeneratedColumn<String>(
    'verse_id',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _updatedAtMeta = const VerificationMeta(
    'updatedAt',
  );
  @override
  late final GeneratedColumn<DateTime> updatedAt = GeneratedColumn<DateTime>(
    'updated_at',
    aliasedName,
    false,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: true,
  );
  @override
  List<GeneratedColumn> get $columns => [accountKey, verseId, updatedAt];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'study_bookmarks';
  @override
  VerificationContext validateIntegrity(
    Insertable<StudyBookmark> instance, {
    bool isInserting = false,
  }) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('account_key')) {
      context.handle(
        _accountKeyMeta,
        accountKey.isAcceptableOrUnknown(data['account_key']!, _accountKeyMeta),
      );
    } else if (isInserting) {
      context.missing(_accountKeyMeta);
    }
    if (data.containsKey('verse_id')) {
      context.handle(
        _verseIdMeta,
        verseId.isAcceptableOrUnknown(data['verse_id']!, _verseIdMeta),
      );
    } else if (isInserting) {
      context.missing(_verseIdMeta);
    }
    if (data.containsKey('updated_at')) {
      context.handle(
        _updatedAtMeta,
        updatedAt.isAcceptableOrUnknown(data['updated_at']!, _updatedAtMeta),
      );
    } else if (isInserting) {
      context.missing(_updatedAtMeta);
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {accountKey, verseId};
  @override
  StudyBookmark map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return StudyBookmark(
      accountKey: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}account_key'],
      )!,
      verseId: attachedDatabase.typeMapping.read(
        DriftSqlType.string,
        data['${effectivePrefix}verse_id'],
      )!,
      updatedAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}updated_at'],
      )!,
    );
  }

  @override
  $StudyBookmarksTable createAlias(String alias) {
    return $StudyBookmarksTable(attachedDatabase, alias);
  }
}

class StudyBookmark extends DataClass implements Insertable<StudyBookmark> {
  final String accountKey;
  final String verseId;
  final DateTime updatedAt;
  const StudyBookmark({
    required this.accountKey,
    required this.verseId,
    required this.updatedAt,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['account_key'] = Variable<String>(accountKey);
    map['verse_id'] = Variable<String>(verseId);
    map['updated_at'] = Variable<DateTime>(updatedAt);
    return map;
  }

  StudyBookmarksCompanion toCompanion(bool nullToAbsent) {
    return StudyBookmarksCompanion(
      accountKey: Value(accountKey),
      verseId: Value(verseId),
      updatedAt: Value(updatedAt),
    );
  }

  factory StudyBookmark.fromJson(
    Map<String, dynamic> json, {
    ValueSerializer? serializer,
  }) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return StudyBookmark(
      accountKey: serializer.fromJson<String>(json['accountKey']),
      verseId: serializer.fromJson<String>(json['verseId']),
      updatedAt: serializer.fromJson<DateTime>(json['updatedAt']),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'accountKey': serializer.toJson<String>(accountKey),
      'verseId': serializer.toJson<String>(verseId),
      'updatedAt': serializer.toJson<DateTime>(updatedAt),
    };
  }

  StudyBookmark copyWith({
    String? accountKey,
    String? verseId,
    DateTime? updatedAt,
  }) => StudyBookmark(
    accountKey: accountKey ?? this.accountKey,
    verseId: verseId ?? this.verseId,
    updatedAt: updatedAt ?? this.updatedAt,
  );
  StudyBookmark copyWithCompanion(StudyBookmarksCompanion data) {
    return StudyBookmark(
      accountKey: data.accountKey.present
          ? data.accountKey.value
          : this.accountKey,
      verseId: data.verseId.present ? data.verseId.value : this.verseId,
      updatedAt: data.updatedAt.present ? data.updatedAt.value : this.updatedAt,
    );
  }

  @override
  String toString() {
    return (StringBuffer('StudyBookmark(')
          ..write('accountKey: $accountKey, ')
          ..write('verseId: $verseId, ')
          ..write('updatedAt: $updatedAt')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode => Object.hash(accountKey, verseId, updatedAt);
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is StudyBookmark &&
          other.accountKey == this.accountKey &&
          other.verseId == this.verseId &&
          other.updatedAt == this.updatedAt);
}

class StudyBookmarksCompanion extends UpdateCompanion<StudyBookmark> {
  final Value<String> accountKey;
  final Value<String> verseId;
  final Value<DateTime> updatedAt;
  final Value<int> rowid;
  const StudyBookmarksCompanion({
    this.accountKey = const Value.absent(),
    this.verseId = const Value.absent(),
    this.updatedAt = const Value.absent(),
    this.rowid = const Value.absent(),
  });
  StudyBookmarksCompanion.insert({
    required String accountKey,
    required String verseId,
    required DateTime updatedAt,
    this.rowid = const Value.absent(),
  }) : accountKey = Value(accountKey),
       verseId = Value(verseId),
       updatedAt = Value(updatedAt);
  static Insertable<StudyBookmark> custom({
    Expression<String>? accountKey,
    Expression<String>? verseId,
    Expression<DateTime>? updatedAt,
    Expression<int>? rowid,
  }) {
    return RawValuesInsertable({
      if (accountKey != null) 'account_key': accountKey,
      if (verseId != null) 'verse_id': verseId,
      if (updatedAt != null) 'updated_at': updatedAt,
      if (rowid != null) 'rowid': rowid,
    });
  }

  StudyBookmarksCompanion copyWith({
    Value<String>? accountKey,
    Value<String>? verseId,
    Value<DateTime>? updatedAt,
    Value<int>? rowid,
  }) {
    return StudyBookmarksCompanion(
      accountKey: accountKey ?? this.accountKey,
      verseId: verseId ?? this.verseId,
      updatedAt: updatedAt ?? this.updatedAt,
      rowid: rowid ?? this.rowid,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (accountKey.present) {
      map['account_key'] = Variable<String>(accountKey.value);
    }
    if (verseId.present) {
      map['verse_id'] = Variable<String>(verseId.value);
    }
    if (updatedAt.present) {
      map['updated_at'] = Variable<DateTime>(updatedAt.value);
    }
    if (rowid.present) {
      map['rowid'] = Variable<int>(rowid.value);
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('StudyBookmarksCompanion(')
          ..write('accountKey: $accountKey, ')
          ..write('verseId: $verseId, ')
          ..write('updatedAt: $updatedAt, ')
          ..write('rowid: $rowid')
          ..write(')'))
        .toString();
  }
}

abstract class _$AppDatabase extends GeneratedDatabase {
  _$AppDatabase(QueryExecutor e) : super(e);
  $AppDatabaseManager get managers => $AppDatabaseManager(this);
  late final $LocalSermonsTable localSermons = $LocalSermonsTable(this);
  late final $LocalSermonTopicsTable localSermonTopics =
      $LocalSermonTopicsTable(this);
  late final $LocalSermonOutlinesTable localSermonOutlines =
      $LocalSermonOutlinesTable(this);
  late final $LocalSermonReferencesTable localSermonReferences =
      $LocalSermonReferencesTable(this);
  late final $LocalSermonProgressTable localSermonProgress =
      $LocalSermonProgressTable(this);
  late final $LocalLifePostsTable localLifePosts = $LocalLifePostsTable(this);
  late final $ReadingProgressTable readingProgress = $ReadingProgressTable(
    this,
  );
  late final $StudyNotesTable studyNotes = $StudyNotesTable(this);
  late final $StudyBookmarksTable studyBookmarks = $StudyBookmarksTable(this);
  @override
  Iterable<TableInfo<Table, Object?>> get allTables =>
      allSchemaEntities.whereType<TableInfo<Table, Object?>>();
  @override
  List<DatabaseSchemaEntity> get allSchemaEntities => [
    localSermons,
    localSermonTopics,
    localSermonOutlines,
    localSermonReferences,
    localSermonProgress,
    localLifePosts,
    readingProgress,
    studyNotes,
    studyBookmarks,
  ];
}

typedef $$LocalSermonsTableCreateCompanionBuilder =
    LocalSermonsCompanion Function({
      required String id,
      required String title,
      required String speaker,
      required DateTime sermonDate,
      Value<String?> series,
      Value<String?> primaryReference,
      required int durationSeconds,
      Value<String?> summary,
      Value<String?> transcriptText,
      Value<String?> transcriptSource,
      Value<String?> transcriptUpdatedAt,
      Value<String?> audioUrl,
      Value<DateTime?> audioUrlExpiresAt,
      Value<String?> thumbnailUrl,
      required DateTime updatedAt,
      Value<int> rowid,
    });
typedef $$LocalSermonsTableUpdateCompanionBuilder =
    LocalSermonsCompanion Function({
      Value<String> id,
      Value<String> title,
      Value<String> speaker,
      Value<DateTime> sermonDate,
      Value<String?> series,
      Value<String?> primaryReference,
      Value<int> durationSeconds,
      Value<String?> summary,
      Value<String?> transcriptText,
      Value<String?> transcriptSource,
      Value<String?> transcriptUpdatedAt,
      Value<String?> audioUrl,
      Value<DateTime?> audioUrlExpiresAt,
      Value<String?> thumbnailUrl,
      Value<DateTime> updatedAt,
      Value<int> rowid,
    });

final class $$LocalSermonsTableReferences
    extends BaseReferences<_$AppDatabase, $LocalSermonsTable, LocalSermon> {
  $$LocalSermonsTableReferences(super.$_db, super.$_table, super.$_typedResult);

  static MultiTypedResultKey<$LocalSermonTopicsTable, List<LocalSermonTopic>>
  _localSermonTopicsRefsTable(_$AppDatabase db) =>
      MultiTypedResultKey.fromTable(
        db.localSermonTopics,
        aliasName: 'local_sermons__id__local_sermon_topics__sermon_id',
      );

  $$LocalSermonTopicsTableProcessedTableManager get localSermonTopicsRefs {
    final manager = $$LocalSermonTopicsTableTableManager(
      $_db,
      $_db.localSermonTopics,
    ).filter((f) => f.sermonId.id.sqlEquals($_itemColumn<String>('id')!));

    final cache = $_typedResult.readTableOrNull(
      _localSermonTopicsRefsTable($_db),
    );
    return ProcessedTableManager(
      manager.$state.copyWith(prefetchedData: cache),
    );
  }

  static MultiTypedResultKey<
    $LocalSermonOutlinesTable,
    List<LocalSermonOutline>
  >
  _localSermonOutlinesRefsTable(_$AppDatabase db) =>
      MultiTypedResultKey.fromTable(
        db.localSermonOutlines,
        aliasName: 'local_sermons__id__local_sermon_outlines__sermon_id',
      );

  $$LocalSermonOutlinesTableProcessedTableManager get localSermonOutlinesRefs {
    final manager = $$LocalSermonOutlinesTableTableManager(
      $_db,
      $_db.localSermonOutlines,
    ).filter((f) => f.sermonId.id.sqlEquals($_itemColumn<String>('id')!));

    final cache = $_typedResult.readTableOrNull(
      _localSermonOutlinesRefsTable($_db),
    );
    return ProcessedTableManager(
      manager.$state.copyWith(prefetchedData: cache),
    );
  }

  static MultiTypedResultKey<
    $LocalSermonReferencesTable,
    List<LocalSermonReference>
  >
  _localSermonReferencesRefsTable(_$AppDatabase db) =>
      MultiTypedResultKey.fromTable(
        db.localSermonReferences,
        aliasName: 'local_sermons__id__local_sermon_references__sermon_id',
      );

  $$LocalSermonReferencesTableProcessedTableManager
  get localSermonReferencesRefs {
    final manager = $$LocalSermonReferencesTableTableManager(
      $_db,
      $_db.localSermonReferences,
    ).filter((f) => f.sermonId.id.sqlEquals($_itemColumn<String>('id')!));

    final cache = $_typedResult.readTableOrNull(
      _localSermonReferencesRefsTable($_db),
    );
    return ProcessedTableManager(
      manager.$state.copyWith(prefetchedData: cache),
    );
  }
}

class $$LocalSermonsTableFilterComposer
    extends Composer<_$AppDatabase, $LocalSermonsTable> {
  $$LocalSermonsTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get title => $composableBuilder(
    column: $table.title,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get speaker => $composableBuilder(
    column: $table.speaker,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get sermonDate => $composableBuilder(
    column: $table.sermonDate,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get series => $composableBuilder(
    column: $table.series,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get primaryReference => $composableBuilder(
    column: $table.primaryReference,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get durationSeconds => $composableBuilder(
    column: $table.durationSeconds,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get summary => $composableBuilder(
    column: $table.summary,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get transcriptText => $composableBuilder(
    column: $table.transcriptText,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get transcriptSource => $composableBuilder(
    column: $table.transcriptSource,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get transcriptUpdatedAt => $composableBuilder(
    column: $table.transcriptUpdatedAt,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get audioUrl => $composableBuilder(
    column: $table.audioUrl,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get audioUrlExpiresAt => $composableBuilder(
    column: $table.audioUrlExpiresAt,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get thumbnailUrl => $composableBuilder(
    column: $table.thumbnailUrl,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnFilters(column),
  );

  Expression<bool> localSermonTopicsRefs(
    Expression<bool> Function($$LocalSermonTopicsTableFilterComposer f) f,
  ) {
    final $$LocalSermonTopicsTableFilterComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.id,
      referencedTable: $db.localSermonTopics,
      getReferencedColumn: (t) => t.sermonId,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonTopicsTableFilterComposer(
            $db: $db,
            $table: $db.localSermonTopics,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return f(composer);
  }

  Expression<bool> localSermonOutlinesRefs(
    Expression<bool> Function($$LocalSermonOutlinesTableFilterComposer f) f,
  ) {
    final $$LocalSermonOutlinesTableFilterComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.id,
      referencedTable: $db.localSermonOutlines,
      getReferencedColumn: (t) => t.sermonId,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonOutlinesTableFilterComposer(
            $db: $db,
            $table: $db.localSermonOutlines,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return f(composer);
  }

  Expression<bool> localSermonReferencesRefs(
    Expression<bool> Function($$LocalSermonReferencesTableFilterComposer f) f,
  ) {
    final $$LocalSermonReferencesTableFilterComposer composer =
        $composerBuilder(
          composer: this,
          getCurrentColumn: (t) => t.id,
          referencedTable: $db.localSermonReferences,
          getReferencedColumn: (t) => t.sermonId,
          builder:
              (
                joinBuilder, {
                $addJoinBuilderToRootComposer,
                $removeJoinBuilderFromRootComposer,
              }) => $$LocalSermonReferencesTableFilterComposer(
                $db: $db,
                $table: $db.localSermonReferences,
                $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
                joinBuilder: joinBuilder,
                $removeJoinBuilderFromRootComposer:
                    $removeJoinBuilderFromRootComposer,
              ),
        );
    return f(composer);
  }
}

class $$LocalSermonsTableOrderingComposer
    extends Composer<_$AppDatabase, $LocalSermonsTable> {
  $$LocalSermonsTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get title => $composableBuilder(
    column: $table.title,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get speaker => $composableBuilder(
    column: $table.speaker,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get sermonDate => $composableBuilder(
    column: $table.sermonDate,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get series => $composableBuilder(
    column: $table.series,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get primaryReference => $composableBuilder(
    column: $table.primaryReference,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get durationSeconds => $composableBuilder(
    column: $table.durationSeconds,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get summary => $composableBuilder(
    column: $table.summary,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get transcriptText => $composableBuilder(
    column: $table.transcriptText,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get transcriptSource => $composableBuilder(
    column: $table.transcriptSource,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get transcriptUpdatedAt => $composableBuilder(
    column: $table.transcriptUpdatedAt,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get audioUrl => $composableBuilder(
    column: $table.audioUrl,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get audioUrlExpiresAt => $composableBuilder(
    column: $table.audioUrlExpiresAt,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get thumbnailUrl => $composableBuilder(
    column: $table.thumbnailUrl,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnOrderings(column),
  );
}

class $$LocalSermonsTableAnnotationComposer
    extends Composer<_$AppDatabase, $LocalSermonsTable> {
  $$LocalSermonsTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get id =>
      $composableBuilder(column: $table.id, builder: (column) => column);

  GeneratedColumn<String> get title =>
      $composableBuilder(column: $table.title, builder: (column) => column);

  GeneratedColumn<String> get speaker =>
      $composableBuilder(column: $table.speaker, builder: (column) => column);

  GeneratedColumn<DateTime> get sermonDate => $composableBuilder(
    column: $table.sermonDate,
    builder: (column) => column,
  );

  GeneratedColumn<String> get series =>
      $composableBuilder(column: $table.series, builder: (column) => column);

  GeneratedColumn<String> get primaryReference => $composableBuilder(
    column: $table.primaryReference,
    builder: (column) => column,
  );

  GeneratedColumn<int> get durationSeconds => $composableBuilder(
    column: $table.durationSeconds,
    builder: (column) => column,
  );

  GeneratedColumn<String> get summary =>
      $composableBuilder(column: $table.summary, builder: (column) => column);

  GeneratedColumn<String> get transcriptText => $composableBuilder(
    column: $table.transcriptText,
    builder: (column) => column,
  );

  GeneratedColumn<String> get transcriptSource => $composableBuilder(
    column: $table.transcriptSource,
    builder: (column) => column,
  );

  GeneratedColumn<String> get transcriptUpdatedAt => $composableBuilder(
    column: $table.transcriptUpdatedAt,
    builder: (column) => column,
  );

  GeneratedColumn<String> get audioUrl =>
      $composableBuilder(column: $table.audioUrl, builder: (column) => column);

  GeneratedColumn<DateTime> get audioUrlExpiresAt => $composableBuilder(
    column: $table.audioUrlExpiresAt,
    builder: (column) => column,
  );

  GeneratedColumn<String> get thumbnailUrl => $composableBuilder(
    column: $table.thumbnailUrl,
    builder: (column) => column,
  );

  GeneratedColumn<DateTime> get updatedAt =>
      $composableBuilder(column: $table.updatedAt, builder: (column) => column);

  Expression<T> localSermonTopicsRefs<T extends Object>(
    Expression<T> Function($$LocalSermonTopicsTableAnnotationComposer a) f,
  ) {
    final $$LocalSermonTopicsTableAnnotationComposer composer =
        $composerBuilder(
          composer: this,
          getCurrentColumn: (t) => t.id,
          referencedTable: $db.localSermonTopics,
          getReferencedColumn: (t) => t.sermonId,
          builder:
              (
                joinBuilder, {
                $addJoinBuilderToRootComposer,
                $removeJoinBuilderFromRootComposer,
              }) => $$LocalSermonTopicsTableAnnotationComposer(
                $db: $db,
                $table: $db.localSermonTopics,
                $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
                joinBuilder: joinBuilder,
                $removeJoinBuilderFromRootComposer:
                    $removeJoinBuilderFromRootComposer,
              ),
        );
    return f(composer);
  }

  Expression<T> localSermonOutlinesRefs<T extends Object>(
    Expression<T> Function($$LocalSermonOutlinesTableAnnotationComposer a) f,
  ) {
    final $$LocalSermonOutlinesTableAnnotationComposer composer =
        $composerBuilder(
          composer: this,
          getCurrentColumn: (t) => t.id,
          referencedTable: $db.localSermonOutlines,
          getReferencedColumn: (t) => t.sermonId,
          builder:
              (
                joinBuilder, {
                $addJoinBuilderToRootComposer,
                $removeJoinBuilderFromRootComposer,
              }) => $$LocalSermonOutlinesTableAnnotationComposer(
                $db: $db,
                $table: $db.localSermonOutlines,
                $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
                joinBuilder: joinBuilder,
                $removeJoinBuilderFromRootComposer:
                    $removeJoinBuilderFromRootComposer,
              ),
        );
    return f(composer);
  }

  Expression<T> localSermonReferencesRefs<T extends Object>(
    Expression<T> Function($$LocalSermonReferencesTableAnnotationComposer a) f,
  ) {
    final $$LocalSermonReferencesTableAnnotationComposer composer =
        $composerBuilder(
          composer: this,
          getCurrentColumn: (t) => t.id,
          referencedTable: $db.localSermonReferences,
          getReferencedColumn: (t) => t.sermonId,
          builder:
              (
                joinBuilder, {
                $addJoinBuilderToRootComposer,
                $removeJoinBuilderFromRootComposer,
              }) => $$LocalSermonReferencesTableAnnotationComposer(
                $db: $db,
                $table: $db.localSermonReferences,
                $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
                joinBuilder: joinBuilder,
                $removeJoinBuilderFromRootComposer:
                    $removeJoinBuilderFromRootComposer,
              ),
        );
    return f(composer);
  }
}

class $$LocalSermonsTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $LocalSermonsTable,
          LocalSermon,
          $$LocalSermonsTableFilterComposer,
          $$LocalSermonsTableOrderingComposer,
          $$LocalSermonsTableAnnotationComposer,
          $$LocalSermonsTableCreateCompanionBuilder,
          $$LocalSermonsTableUpdateCompanionBuilder,
          (LocalSermon, $$LocalSermonsTableReferences),
          LocalSermon,
          PrefetchHooks Function({
            bool localSermonTopicsRefs,
            bool localSermonOutlinesRefs,
            bool localSermonReferencesRefs,
          })
        > {
  $$LocalSermonsTableTableManager(_$AppDatabase db, $LocalSermonsTable table)
    : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$LocalSermonsTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$LocalSermonsTableOrderingComposer($db: db, $table: table),
          createComputedFieldComposer: () =>
              $$LocalSermonsTableAnnotationComposer($db: db, $table: table),
          updateCompanionCallback:
              ({
                Value<String> id = const Value.absent(),
                Value<String> title = const Value.absent(),
                Value<String> speaker = const Value.absent(),
                Value<DateTime> sermonDate = const Value.absent(),
                Value<String?> series = const Value.absent(),
                Value<String?> primaryReference = const Value.absent(),
                Value<int> durationSeconds = const Value.absent(),
                Value<String?> summary = const Value.absent(),
                Value<String?> transcriptText = const Value.absent(),
                Value<String?> transcriptSource = const Value.absent(),
                Value<String?> transcriptUpdatedAt = const Value.absent(),
                Value<String?> audioUrl = const Value.absent(),
                Value<DateTime?> audioUrlExpiresAt = const Value.absent(),
                Value<String?> thumbnailUrl = const Value.absent(),
                Value<DateTime> updatedAt = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonsCompanion(
                id: id,
                title: title,
                speaker: speaker,
                sermonDate: sermonDate,
                series: series,
                primaryReference: primaryReference,
                durationSeconds: durationSeconds,
                summary: summary,
                transcriptText: transcriptText,
                transcriptSource: transcriptSource,
                transcriptUpdatedAt: transcriptUpdatedAt,
                audioUrl: audioUrl,
                audioUrlExpiresAt: audioUrlExpiresAt,
                thumbnailUrl: thumbnailUrl,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String id,
                required String title,
                required String speaker,
                required DateTime sermonDate,
                Value<String?> series = const Value.absent(),
                Value<String?> primaryReference = const Value.absent(),
                required int durationSeconds,
                Value<String?> summary = const Value.absent(),
                Value<String?> transcriptText = const Value.absent(),
                Value<String?> transcriptSource = const Value.absent(),
                Value<String?> transcriptUpdatedAt = const Value.absent(),
                Value<String?> audioUrl = const Value.absent(),
                Value<DateTime?> audioUrlExpiresAt = const Value.absent(),
                Value<String?> thumbnailUrl = const Value.absent(),
                required DateTime updatedAt,
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonsCompanion.insert(
                id: id,
                title: title,
                speaker: speaker,
                sermonDate: sermonDate,
                series: series,
                primaryReference: primaryReference,
                durationSeconds: durationSeconds,
                summary: summary,
                transcriptText: transcriptText,
                transcriptSource: transcriptSource,
                transcriptUpdatedAt: transcriptUpdatedAt,
                audioUrl: audioUrl,
                audioUrlExpiresAt: audioUrlExpiresAt,
                thumbnailUrl: thumbnailUrl,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$LocalSermonsTable, LocalSermon>(table),
                  $$LocalSermonsTableReferences(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback:
              ({
                localSermonTopicsRefs = false,
                localSermonOutlinesRefs = false,
                localSermonReferencesRefs = false,
              }) {
                return PrefetchHooks(
                  db: db,
                  explicitlyWatchedTables: [
                    if (localSermonTopicsRefs) db.localSermonTopics,
                    if (localSermonOutlinesRefs) db.localSermonOutlines,
                    if (localSermonReferencesRefs) db.localSermonReferences,
                  ],
                  addJoins: null,
                  getPrefetchedDataCallback: (items) async {
                    return [
                      if (localSermonTopicsRefs)
                        await $_getPrefetchedData<
                          LocalSermon,
                          $LocalSermonsTable,
                          LocalSermonTopic
                        >(
                          currentTable: table,
                          referencedTable: $$LocalSermonsTableReferences
                              ._localSermonTopicsRefsTable(db),
                          managerFromTypedResult: (p0) =>
                              $$LocalSermonsTableReferences(
                                db,
                                table,
                                p0,
                              ).localSermonTopicsRefs,
                          referencedItemsForCurrentItem:
                              (item, referencedItems) => referencedItems.where(
                                (e) => e.sermonId == item.id,
                              ),
                          typedResults: items,
                        ),
                      if (localSermonOutlinesRefs)
                        await $_getPrefetchedData<
                          LocalSermon,
                          $LocalSermonsTable,
                          LocalSermonOutline
                        >(
                          currentTable: table,
                          referencedTable: $$LocalSermonsTableReferences
                              ._localSermonOutlinesRefsTable(db),
                          managerFromTypedResult: (p0) =>
                              $$LocalSermonsTableReferences(
                                db,
                                table,
                                p0,
                              ).localSermonOutlinesRefs,
                          referencedItemsForCurrentItem:
                              (item, referencedItems) => referencedItems.where(
                                (e) => e.sermonId == item.id,
                              ),
                          typedResults: items,
                        ),
                      if (localSermonReferencesRefs)
                        await $_getPrefetchedData<
                          LocalSermon,
                          $LocalSermonsTable,
                          LocalSermonReference
                        >(
                          currentTable: table,
                          referencedTable: $$LocalSermonsTableReferences
                              ._localSermonReferencesRefsTable(db),
                          managerFromTypedResult: (p0) =>
                              $$LocalSermonsTableReferences(
                                db,
                                table,
                                p0,
                              ).localSermonReferencesRefs,
                          referencedItemsForCurrentItem:
                              (item, referencedItems) => referencedItems.where(
                                (e) => e.sermonId == item.id,
                              ),
                          typedResults: items,
                        ),
                    ];
                  },
                );
              },
        ),
      );
}

typedef $$LocalSermonsTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $LocalSermonsTable,
      LocalSermon,
      $$LocalSermonsTableFilterComposer,
      $$LocalSermonsTableOrderingComposer,
      $$LocalSermonsTableAnnotationComposer,
      $$LocalSermonsTableCreateCompanionBuilder,
      $$LocalSermonsTableUpdateCompanionBuilder,
      (LocalSermon, $$LocalSermonsTableReferences),
      LocalSermon,
      PrefetchHooks Function({
        bool localSermonTopicsRefs,
        bool localSermonOutlinesRefs,
        bool localSermonReferencesRefs,
      })
    >;
typedef $$LocalSermonTopicsTableCreateCompanionBuilder =
    LocalSermonTopicsCompanion Function({
      required String sermonId,
      required String topic,
      required int position,
      Value<int> rowid,
    });
typedef $$LocalSermonTopicsTableUpdateCompanionBuilder =
    LocalSermonTopicsCompanion Function({
      Value<String> sermonId,
      Value<String> topic,
      Value<int> position,
      Value<int> rowid,
    });

final class $$LocalSermonTopicsTableReferences
    extends
        BaseReferences<
          _$AppDatabase,
          $LocalSermonTopicsTable,
          LocalSermonTopic
        > {
  $$LocalSermonTopicsTableReferences(
    super.$_db,
    super.$_table,
    super.$_typedResult,
  );

  static $LocalSermonsTable _sermonIdTable(_$AppDatabase db) => db.localSermons
      .createAlias('local_sermon_topics__sermon_id__local_sermons__id');

  $$LocalSermonsTableProcessedTableManager get sermonId {
    final $_column = $_itemColumn<String>('sermon_id')!;

    final manager = $$LocalSermonsTableTableManager(
      $_db,
      $_db.localSermons,
    ).filter((f) => f.id.sqlEquals($_column));
    final item = $_typedResult.readTableOrNull(_sermonIdTable($_db));
    if (item == null) return manager;
    return ProcessedTableManager(
      manager.$state.copyWith(prefetchedData: [item]),
    );
  }
}

class $$LocalSermonTopicsTableFilterComposer
    extends Composer<_$AppDatabase, $LocalSermonTopicsTable> {
  $$LocalSermonTopicsTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get topic => $composableBuilder(
    column: $table.topic,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get position => $composableBuilder(
    column: $table.position,
    builder: (column) => ColumnFilters(column),
  );

  $$LocalSermonsTableFilterComposer get sermonId {
    final $$LocalSermonsTableFilterComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableFilterComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonTopicsTableOrderingComposer
    extends Composer<_$AppDatabase, $LocalSermonTopicsTable> {
  $$LocalSermonTopicsTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get topic => $composableBuilder(
    column: $table.topic,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get position => $composableBuilder(
    column: $table.position,
    builder: (column) => ColumnOrderings(column),
  );

  $$LocalSermonsTableOrderingComposer get sermonId {
    final $$LocalSermonsTableOrderingComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableOrderingComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonTopicsTableAnnotationComposer
    extends Composer<_$AppDatabase, $LocalSermonTopicsTable> {
  $$LocalSermonTopicsTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get topic =>
      $composableBuilder(column: $table.topic, builder: (column) => column);

  GeneratedColumn<int> get position =>
      $composableBuilder(column: $table.position, builder: (column) => column);

  $$LocalSermonsTableAnnotationComposer get sermonId {
    final $$LocalSermonsTableAnnotationComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableAnnotationComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonTopicsTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $LocalSermonTopicsTable,
          LocalSermonTopic,
          $$LocalSermonTopicsTableFilterComposer,
          $$LocalSermonTopicsTableOrderingComposer,
          $$LocalSermonTopicsTableAnnotationComposer,
          $$LocalSermonTopicsTableCreateCompanionBuilder,
          $$LocalSermonTopicsTableUpdateCompanionBuilder,
          (LocalSermonTopic, $$LocalSermonTopicsTableReferences),
          LocalSermonTopic,
          PrefetchHooks Function({bool sermonId})
        > {
  $$LocalSermonTopicsTableTableManager(
    _$AppDatabase db,
    $LocalSermonTopicsTable table,
  ) : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$LocalSermonTopicsTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$LocalSermonTopicsTableOrderingComposer($db: db, $table: table),
          createComputedFieldComposer: () =>
              $$LocalSermonTopicsTableAnnotationComposer(
                $db: db,
                $table: table,
              ),
          updateCompanionCallback:
              ({
                Value<String> sermonId = const Value.absent(),
                Value<String> topic = const Value.absent(),
                Value<int> position = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonTopicsCompanion(
                sermonId: sermonId,
                topic: topic,
                position: position,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String sermonId,
                required String topic,
                required int position,
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonTopicsCompanion.insert(
                sermonId: sermonId,
                topic: topic,
                position: position,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$LocalSermonTopicsTable, LocalSermonTopic>(table),
                  $$LocalSermonTopicsTableReferences(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: ({sermonId = false}) {
            return PrefetchHooks(
              db: db,
              explicitlyWatchedTables: [],
              addJoins:
                  <
                    T extends TableManagerState<
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic
                    >
                  >(state) {
                    if (sermonId) {
                      state = state.withJoin(
                        currentTable: table,
                        currentColumn: table.sermonId,
                        referencedTable: $$LocalSermonTopicsTableReferences
                            ._sermonIdTable(db),
                        referencedColumn: $$LocalSermonTopicsTableReferences
                            ._sermonIdTable(db)
                            .id,
                      ) as T;
                    }

                    return state;
                  },
              getPrefetchedDataCallback: (items) async {
                return [];
              },
            );
          },
        ),
      );
}

typedef $$LocalSermonTopicsTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $LocalSermonTopicsTable,
      LocalSermonTopic,
      $$LocalSermonTopicsTableFilterComposer,
      $$LocalSermonTopicsTableOrderingComposer,
      $$LocalSermonTopicsTableAnnotationComposer,
      $$LocalSermonTopicsTableCreateCompanionBuilder,
      $$LocalSermonTopicsTableUpdateCompanionBuilder,
      (LocalSermonTopic, $$LocalSermonTopicsTableReferences),
      LocalSermonTopic,
      PrefetchHooks Function({bool sermonId})
    >;
typedef $$LocalSermonOutlinesTableCreateCompanionBuilder =
    LocalSermonOutlinesCompanion Function({
      required String id,
      required String sermonId,
      required String title,
      required String summary,
      required int startSeconds,
      required int position,
      Value<int> rowid,
    });
typedef $$LocalSermonOutlinesTableUpdateCompanionBuilder =
    LocalSermonOutlinesCompanion Function({
      Value<String> id,
      Value<String> sermonId,
      Value<String> title,
      Value<String> summary,
      Value<int> startSeconds,
      Value<int> position,
      Value<int> rowid,
    });

final class $$LocalSermonOutlinesTableReferences
    extends
        BaseReferences<
          _$AppDatabase,
          $LocalSermonOutlinesTable,
          LocalSermonOutline
        > {
  $$LocalSermonOutlinesTableReferences(
    super.$_db,
    super.$_table,
    super.$_typedResult,
  );

  static $LocalSermonsTable _sermonIdTable(_$AppDatabase db) => db.localSermons
      .createAlias('local_sermon_outlines__sermon_id__local_sermons__id');

  $$LocalSermonsTableProcessedTableManager get sermonId {
    final $_column = $_itemColumn<String>('sermon_id')!;

    final manager = $$LocalSermonsTableTableManager(
      $_db,
      $_db.localSermons,
    ).filter((f) => f.id.sqlEquals($_column));
    final item = $_typedResult.readTableOrNull(_sermonIdTable($_db));
    if (item == null) return manager;
    return ProcessedTableManager(
      manager.$state.copyWith(prefetchedData: [item]),
    );
  }
}

class $$LocalSermonOutlinesTableFilterComposer
    extends Composer<_$AppDatabase, $LocalSermonOutlinesTable> {
  $$LocalSermonOutlinesTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get title => $composableBuilder(
    column: $table.title,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get summary => $composableBuilder(
    column: $table.summary,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get startSeconds => $composableBuilder(
    column: $table.startSeconds,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get position => $composableBuilder(
    column: $table.position,
    builder: (column) => ColumnFilters(column),
  );

  $$LocalSermonsTableFilterComposer get sermonId {
    final $$LocalSermonsTableFilterComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableFilterComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonOutlinesTableOrderingComposer
    extends Composer<_$AppDatabase, $LocalSermonOutlinesTable> {
  $$LocalSermonOutlinesTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get title => $composableBuilder(
    column: $table.title,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get summary => $composableBuilder(
    column: $table.summary,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get startSeconds => $composableBuilder(
    column: $table.startSeconds,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get position => $composableBuilder(
    column: $table.position,
    builder: (column) => ColumnOrderings(column),
  );

  $$LocalSermonsTableOrderingComposer get sermonId {
    final $$LocalSermonsTableOrderingComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableOrderingComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonOutlinesTableAnnotationComposer
    extends Composer<_$AppDatabase, $LocalSermonOutlinesTable> {
  $$LocalSermonOutlinesTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get id =>
      $composableBuilder(column: $table.id, builder: (column) => column);

  GeneratedColumn<String> get title =>
      $composableBuilder(column: $table.title, builder: (column) => column);

  GeneratedColumn<String> get summary =>
      $composableBuilder(column: $table.summary, builder: (column) => column);

  GeneratedColumn<int> get startSeconds => $composableBuilder(
    column: $table.startSeconds,
    builder: (column) => column,
  );

  GeneratedColumn<int> get position =>
      $composableBuilder(column: $table.position, builder: (column) => column);

  $$LocalSermonsTableAnnotationComposer get sermonId {
    final $$LocalSermonsTableAnnotationComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableAnnotationComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonOutlinesTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $LocalSermonOutlinesTable,
          LocalSermonOutline,
          $$LocalSermonOutlinesTableFilterComposer,
          $$LocalSermonOutlinesTableOrderingComposer,
          $$LocalSermonOutlinesTableAnnotationComposer,
          $$LocalSermonOutlinesTableCreateCompanionBuilder,
          $$LocalSermonOutlinesTableUpdateCompanionBuilder,
          (LocalSermonOutline, $$LocalSermonOutlinesTableReferences),
          LocalSermonOutline,
          PrefetchHooks Function({bool sermonId})
        > {
  $$LocalSermonOutlinesTableTableManager(
    _$AppDatabase db,
    $LocalSermonOutlinesTable table,
  ) : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$LocalSermonOutlinesTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$LocalSermonOutlinesTableOrderingComposer(
                $db: db,
                $table: table,
              ),
          createComputedFieldComposer: () =>
              $$LocalSermonOutlinesTableAnnotationComposer(
                $db: db,
                $table: table,
              ),
          updateCompanionCallback:
              ({
                Value<String> id = const Value.absent(),
                Value<String> sermonId = const Value.absent(),
                Value<String> title = const Value.absent(),
                Value<String> summary = const Value.absent(),
                Value<int> startSeconds = const Value.absent(),
                Value<int> position = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonOutlinesCompanion(
                id: id,
                sermonId: sermonId,
                title: title,
                summary: summary,
                startSeconds: startSeconds,
                position: position,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String id,
                required String sermonId,
                required String title,
                required String summary,
                required int startSeconds,
                required int position,
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonOutlinesCompanion.insert(
                id: id,
                sermonId: sermonId,
                title: title,
                summary: summary,
                startSeconds: startSeconds,
                position: position,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$LocalSermonOutlinesTable, LocalSermonOutline>(
                    table,
                  ),
                  $$LocalSermonOutlinesTableReferences(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: ({sermonId = false}) {
            return PrefetchHooks(
              db: db,
              explicitlyWatchedTables: [],
              addJoins:
                  <
                    T extends TableManagerState<
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic
                    >
                  >(state) {
                    if (sermonId) {
                      state = state.withJoin(
                        currentTable: table,
                        currentColumn: table.sermonId,
                        referencedTable: $$LocalSermonOutlinesTableReferences
                            ._sermonIdTable(db),
                        referencedColumn: $$LocalSermonOutlinesTableReferences
                            ._sermonIdTable(db)
                            .id,
                      ) as T;
                    }

                    return state;
                  },
              getPrefetchedDataCallback: (items) async {
                return [];
              },
            );
          },
        ),
      );
}

typedef $$LocalSermonOutlinesTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $LocalSermonOutlinesTable,
      LocalSermonOutline,
      $$LocalSermonOutlinesTableFilterComposer,
      $$LocalSermonOutlinesTableOrderingComposer,
      $$LocalSermonOutlinesTableAnnotationComposer,
      $$LocalSermonOutlinesTableCreateCompanionBuilder,
      $$LocalSermonOutlinesTableUpdateCompanionBuilder,
      (LocalSermonOutline, $$LocalSermonOutlinesTableReferences),
      LocalSermonOutline,
      PrefetchHooks Function({bool sermonId})
    >;
typedef $$LocalSermonReferencesTableCreateCompanionBuilder =
    LocalSermonReferencesCompanion Function({
      required String id,
      required String sermonId,
      required String verseId,
      required String referenceText,
      Value<String?> note,
      Value<int?> startSeconds,
      Value<int> rowid,
    });
typedef $$LocalSermonReferencesTableUpdateCompanionBuilder =
    LocalSermonReferencesCompanion Function({
      Value<String> id,
      Value<String> sermonId,
      Value<String> verseId,
      Value<String> referenceText,
      Value<String?> note,
      Value<int?> startSeconds,
      Value<int> rowid,
    });

final class $$LocalSermonReferencesTableReferences
    extends
        BaseReferences<
          _$AppDatabase,
          $LocalSermonReferencesTable,
          LocalSermonReference
        > {
  $$LocalSermonReferencesTableReferences(
    super.$_db,
    super.$_table,
    super.$_typedResult,
  );

  static $LocalSermonsTable _sermonIdTable(_$AppDatabase db) => db.localSermons
      .createAlias('local_sermon_references__sermon_id__local_sermons__id');

  $$LocalSermonsTableProcessedTableManager get sermonId {
    final $_column = $_itemColumn<String>('sermon_id')!;

    final manager = $$LocalSermonsTableTableManager(
      $_db,
      $_db.localSermons,
    ).filter((f) => f.id.sqlEquals($_column));
    final item = $_typedResult.readTableOrNull(_sermonIdTable($_db));
    if (item == null) return manager;
    return ProcessedTableManager(
      manager.$state.copyWith(prefetchedData: [item]),
    );
  }
}

class $$LocalSermonReferencesTableFilterComposer
    extends Composer<_$AppDatabase, $LocalSermonReferencesTable> {
  $$LocalSermonReferencesTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get referenceText => $composableBuilder(
    column: $table.referenceText,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get note => $composableBuilder(
    column: $table.note,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get startSeconds => $composableBuilder(
    column: $table.startSeconds,
    builder: (column) => ColumnFilters(column),
  );

  $$LocalSermonsTableFilterComposer get sermonId {
    final $$LocalSermonsTableFilterComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableFilterComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonReferencesTableOrderingComposer
    extends Composer<_$AppDatabase, $LocalSermonReferencesTable> {
  $$LocalSermonReferencesTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get referenceText => $composableBuilder(
    column: $table.referenceText,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get note => $composableBuilder(
    column: $table.note,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get startSeconds => $composableBuilder(
    column: $table.startSeconds,
    builder: (column) => ColumnOrderings(column),
  );

  $$LocalSermonsTableOrderingComposer get sermonId {
    final $$LocalSermonsTableOrderingComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableOrderingComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonReferencesTableAnnotationComposer
    extends Composer<_$AppDatabase, $LocalSermonReferencesTable> {
  $$LocalSermonReferencesTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get id =>
      $composableBuilder(column: $table.id, builder: (column) => column);

  GeneratedColumn<String> get verseId =>
      $composableBuilder(column: $table.verseId, builder: (column) => column);

  GeneratedColumn<String> get referenceText => $composableBuilder(
    column: $table.referenceText,
    builder: (column) => column,
  );

  GeneratedColumn<String> get note =>
      $composableBuilder(column: $table.note, builder: (column) => column);

  GeneratedColumn<int> get startSeconds => $composableBuilder(
    column: $table.startSeconds,
    builder: (column) => column,
  );

  $$LocalSermonsTableAnnotationComposer get sermonId {
    final $$LocalSermonsTableAnnotationComposer composer = $composerBuilder(
      composer: this,
      getCurrentColumn: (t) => t.sermonId,
      referencedTable: $db.localSermons,
      getReferencedColumn: (t) => t.id,
      builder:
          (
            joinBuilder, {
            $addJoinBuilderToRootComposer,
            $removeJoinBuilderFromRootComposer,
          }) => $$LocalSermonsTableAnnotationComposer(
            $db: $db,
            $table: $db.localSermons,
            $addJoinBuilderToRootComposer: $addJoinBuilderToRootComposer,
            joinBuilder: joinBuilder,
            $removeJoinBuilderFromRootComposer:
                $removeJoinBuilderFromRootComposer,
          ),
    );
    return composer;
  }
}

class $$LocalSermonReferencesTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $LocalSermonReferencesTable,
          LocalSermonReference,
          $$LocalSermonReferencesTableFilterComposer,
          $$LocalSermonReferencesTableOrderingComposer,
          $$LocalSermonReferencesTableAnnotationComposer,
          $$LocalSermonReferencesTableCreateCompanionBuilder,
          $$LocalSermonReferencesTableUpdateCompanionBuilder,
          (LocalSermonReference, $$LocalSermonReferencesTableReferences),
          LocalSermonReference,
          PrefetchHooks Function({bool sermonId})
        > {
  $$LocalSermonReferencesTableTableManager(
    _$AppDatabase db,
    $LocalSermonReferencesTable table,
  ) : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$LocalSermonReferencesTableFilterComposer(
                $db: db,
                $table: table,
              ),
          createOrderingComposer: () =>
              $$LocalSermonReferencesTableOrderingComposer(
                $db: db,
                $table: table,
              ),
          createComputedFieldComposer: () =>
              $$LocalSermonReferencesTableAnnotationComposer(
                $db: db,
                $table: table,
              ),
          updateCompanionCallback:
              ({
                Value<String> id = const Value.absent(),
                Value<String> sermonId = const Value.absent(),
                Value<String> verseId = const Value.absent(),
                Value<String> referenceText = const Value.absent(),
                Value<String?> note = const Value.absent(),
                Value<int?> startSeconds = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonReferencesCompanion(
                id: id,
                sermonId: sermonId,
                verseId: verseId,
                referenceText: referenceText,
                note: note,
                startSeconds: startSeconds,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String id,
                required String sermonId,
                required String verseId,
                required String referenceText,
                Value<String?> note = const Value.absent(),
                Value<int?> startSeconds = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonReferencesCompanion.insert(
                id: id,
                sermonId: sermonId,
                verseId: verseId,
                referenceText: referenceText,
                note: note,
                startSeconds: startSeconds,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<
                    $LocalSermonReferencesTable,
                    LocalSermonReference
                  >(table),
                  $$LocalSermonReferencesTableReferences(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: ({sermonId = false}) {
            return PrefetchHooks(
              db: db,
              explicitlyWatchedTables: [],
              addJoins:
                  <
                    T extends TableManagerState<
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic,
                      dynamic
                    >
                  >(state) {
                    if (sermonId) {
                      state = state.withJoin(
                        currentTable: table,
                        currentColumn: table.sermonId,
                        referencedTable: $$LocalSermonReferencesTableReferences
                            ._sermonIdTable(db),
                        referencedColumn: $$LocalSermonReferencesTableReferences
                            ._sermonIdTable(db)
                            .id,
                      ) as T;
                    }

                    return state;
                  },
              getPrefetchedDataCallback: (items) async {
                return [];
              },
            );
          },
        ),
      );
}

typedef $$LocalSermonReferencesTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $LocalSermonReferencesTable,
      LocalSermonReference,
      $$LocalSermonReferencesTableFilterComposer,
      $$LocalSermonReferencesTableOrderingComposer,
      $$LocalSermonReferencesTableAnnotationComposer,
      $$LocalSermonReferencesTableCreateCompanionBuilder,
      $$LocalSermonReferencesTableUpdateCompanionBuilder,
      (LocalSermonReference, $$LocalSermonReferencesTableReferences),
      LocalSermonReference,
      PrefetchHooks Function({bool sermonId})
    >;
typedef $$LocalSermonProgressTableCreateCompanionBuilder =
    LocalSermonProgressCompanion Function({
      required String accountKey,
      required String sermonId,
      required int positionSeconds,
      required DateTime updatedAt,
      Value<int> rowid,
    });
typedef $$LocalSermonProgressTableUpdateCompanionBuilder =
    LocalSermonProgressCompanion Function({
      Value<String> accountKey,
      Value<String> sermonId,
      Value<int> positionSeconds,
      Value<DateTime> updatedAt,
      Value<int> rowid,
    });

class $$LocalSermonProgressTableFilterComposer
    extends Composer<_$AppDatabase, $LocalSermonProgressTable> {
  $$LocalSermonProgressTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get sermonId => $composableBuilder(
    column: $table.sermonId,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get positionSeconds => $composableBuilder(
    column: $table.positionSeconds,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnFilters(column),
  );
}

class $$LocalSermonProgressTableOrderingComposer
    extends Composer<_$AppDatabase, $LocalSermonProgressTable> {
  $$LocalSermonProgressTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get sermonId => $composableBuilder(
    column: $table.sermonId,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get positionSeconds => $composableBuilder(
    column: $table.positionSeconds,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnOrderings(column),
  );
}

class $$LocalSermonProgressTableAnnotationComposer
    extends Composer<_$AppDatabase, $LocalSermonProgressTable> {
  $$LocalSermonProgressTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => column,
  );

  GeneratedColumn<String> get sermonId =>
      $composableBuilder(column: $table.sermonId, builder: (column) => column);

  GeneratedColumn<int> get positionSeconds => $composableBuilder(
    column: $table.positionSeconds,
    builder: (column) => column,
  );

  GeneratedColumn<DateTime> get updatedAt =>
      $composableBuilder(column: $table.updatedAt, builder: (column) => column);
}

class $$LocalSermonProgressTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $LocalSermonProgressTable,
          LocalSermonProgressEntry,
          $$LocalSermonProgressTableFilterComposer,
          $$LocalSermonProgressTableOrderingComposer,
          $$LocalSermonProgressTableAnnotationComposer,
          $$LocalSermonProgressTableCreateCompanionBuilder,
          $$LocalSermonProgressTableUpdateCompanionBuilder,
          (
            LocalSermonProgressEntry,
            BaseReferences<
              _$AppDatabase,
              $LocalSermonProgressTable,
              LocalSermonProgressEntry
            >,
          ),
          LocalSermonProgressEntry,
          PrefetchHooks Function()
        > {
  $$LocalSermonProgressTableTableManager(
    _$AppDatabase db,
    $LocalSermonProgressTable table,
  ) : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$LocalSermonProgressTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$LocalSermonProgressTableOrderingComposer(
                $db: db,
                $table: table,
              ),
          createComputedFieldComposer: () =>
              $$LocalSermonProgressTableAnnotationComposer(
                $db: db,
                $table: table,
              ),
          updateCompanionCallback:
              ({
                Value<String> accountKey = const Value.absent(),
                Value<String> sermonId = const Value.absent(),
                Value<int> positionSeconds = const Value.absent(),
                Value<DateTime> updatedAt = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonProgressCompanion(
                accountKey: accountKey,
                sermonId: sermonId,
                positionSeconds: positionSeconds,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String accountKey,
                required String sermonId,
                required int positionSeconds,
                required DateTime updatedAt,
                Value<int> rowid = const Value.absent(),
              }) => LocalSermonProgressCompanion.insert(
                accountKey: accountKey,
                sermonId: sermonId,
                positionSeconds: positionSeconds,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<
                    $LocalSermonProgressTable,
                    LocalSermonProgressEntry
                  >(table),
                  BaseReferences<
                    _$AppDatabase,
                    $LocalSermonProgressTable,
                    LocalSermonProgressEntry
                  >(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: null,
        ),
      );
}

typedef $$LocalSermonProgressTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $LocalSermonProgressTable,
      LocalSermonProgressEntry,
      $$LocalSermonProgressTableFilterComposer,
      $$LocalSermonProgressTableOrderingComposer,
      $$LocalSermonProgressTableAnnotationComposer,
      $$LocalSermonProgressTableCreateCompanionBuilder,
      $$LocalSermonProgressTableUpdateCompanionBuilder,
      (
        LocalSermonProgressEntry,
        BaseReferences<
          _$AppDatabase,
          $LocalSermonProgressTable,
          LocalSermonProgressEntry
        >,
      ),
      LocalSermonProgressEntry,
      PrefetchHooks Function()
    >;
typedef $$LocalLifePostsTableCreateCompanionBuilder =
    LocalLifePostsCompanion Function({
      required String id,
      required String type,
      required String title,
      required String body,
      Value<String> meta,
      Value<String> iconName,
      Value<DateTime?> startsAt,
      Value<DateTime?> endsAt,
      required String visibility,
      Value<String> status,
      Value<String?> imageUrl,
      Value<int> sort,
      Value<String?> ctaLabel,
      Value<String?> ctaUrl,
      Value<bool> registrationEnabled,
      Value<int?> registrationCapacity,
      Value<DateTime?> registrationDeadline,
      Value<bool> registrationAllowCancellation,
      Value<int> registrationMaxPartySize,
      required DateTime updatedAt,
      Value<int> rowid,
    });
typedef $$LocalLifePostsTableUpdateCompanionBuilder =
    LocalLifePostsCompanion Function({
      Value<String> id,
      Value<String> type,
      Value<String> title,
      Value<String> body,
      Value<String> meta,
      Value<String> iconName,
      Value<DateTime?> startsAt,
      Value<DateTime?> endsAt,
      Value<String> visibility,
      Value<String> status,
      Value<String?> imageUrl,
      Value<int> sort,
      Value<String?> ctaLabel,
      Value<String?> ctaUrl,
      Value<bool> registrationEnabled,
      Value<int?> registrationCapacity,
      Value<DateTime?> registrationDeadline,
      Value<bool> registrationAllowCancellation,
      Value<int> registrationMaxPartySize,
      Value<DateTime> updatedAt,
      Value<int> rowid,
    });

class $$LocalLifePostsTableFilterComposer
    extends Composer<_$AppDatabase, $LocalLifePostsTable> {
  $$LocalLifePostsTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get type => $composableBuilder(
    column: $table.type,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get title => $composableBuilder(
    column: $table.title,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get body => $composableBuilder(
    column: $table.body,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get meta => $composableBuilder(
    column: $table.meta,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get iconName => $composableBuilder(
    column: $table.iconName,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get startsAt => $composableBuilder(
    column: $table.startsAt,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get endsAt => $composableBuilder(
    column: $table.endsAt,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get visibility => $composableBuilder(
    column: $table.visibility,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get status => $composableBuilder(
    column: $table.status,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get imageUrl => $composableBuilder(
    column: $table.imageUrl,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get sort => $composableBuilder(
    column: $table.sort,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get ctaLabel => $composableBuilder(
    column: $table.ctaLabel,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get ctaUrl => $composableBuilder(
    column: $table.ctaUrl,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<bool> get registrationEnabled => $composableBuilder(
    column: $table.registrationEnabled,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get registrationCapacity => $composableBuilder(
    column: $table.registrationCapacity,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get registrationDeadline => $composableBuilder(
    column: $table.registrationDeadline,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<bool> get registrationAllowCancellation => $composableBuilder(
    column: $table.registrationAllowCancellation,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get registrationMaxPartySize => $composableBuilder(
    column: $table.registrationMaxPartySize,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnFilters(column),
  );
}

class $$LocalLifePostsTableOrderingComposer
    extends Composer<_$AppDatabase, $LocalLifePostsTable> {
  $$LocalLifePostsTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get id => $composableBuilder(
    column: $table.id,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get type => $composableBuilder(
    column: $table.type,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get title => $composableBuilder(
    column: $table.title,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get body => $composableBuilder(
    column: $table.body,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get meta => $composableBuilder(
    column: $table.meta,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get iconName => $composableBuilder(
    column: $table.iconName,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get startsAt => $composableBuilder(
    column: $table.startsAt,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get endsAt => $composableBuilder(
    column: $table.endsAt,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get visibility => $composableBuilder(
    column: $table.visibility,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get status => $composableBuilder(
    column: $table.status,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get imageUrl => $composableBuilder(
    column: $table.imageUrl,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get sort => $composableBuilder(
    column: $table.sort,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get ctaLabel => $composableBuilder(
    column: $table.ctaLabel,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get ctaUrl => $composableBuilder(
    column: $table.ctaUrl,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<bool> get registrationEnabled => $composableBuilder(
    column: $table.registrationEnabled,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get registrationCapacity => $composableBuilder(
    column: $table.registrationCapacity,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get registrationDeadline => $composableBuilder(
    column: $table.registrationDeadline,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<bool> get registrationAllowCancellation => $composableBuilder(
    column: $table.registrationAllowCancellation,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get registrationMaxPartySize => $composableBuilder(
    column: $table.registrationMaxPartySize,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnOrderings(column),
  );
}

class $$LocalLifePostsTableAnnotationComposer
    extends Composer<_$AppDatabase, $LocalLifePostsTable> {
  $$LocalLifePostsTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get id =>
      $composableBuilder(column: $table.id, builder: (column) => column);

  GeneratedColumn<String> get type =>
      $composableBuilder(column: $table.type, builder: (column) => column);

  GeneratedColumn<String> get title =>
      $composableBuilder(column: $table.title, builder: (column) => column);

  GeneratedColumn<String> get body =>
      $composableBuilder(column: $table.body, builder: (column) => column);

  GeneratedColumn<String> get meta =>
      $composableBuilder(column: $table.meta, builder: (column) => column);

  GeneratedColumn<String> get iconName =>
      $composableBuilder(column: $table.iconName, builder: (column) => column);

  GeneratedColumn<DateTime> get startsAt =>
      $composableBuilder(column: $table.startsAt, builder: (column) => column);

  GeneratedColumn<DateTime> get endsAt =>
      $composableBuilder(column: $table.endsAt, builder: (column) => column);

  GeneratedColumn<String> get visibility => $composableBuilder(
    column: $table.visibility,
    builder: (column) => column,
  );

  GeneratedColumn<String> get status =>
      $composableBuilder(column: $table.status, builder: (column) => column);

  GeneratedColumn<String> get imageUrl =>
      $composableBuilder(column: $table.imageUrl, builder: (column) => column);

  GeneratedColumn<int> get sort =>
      $composableBuilder(column: $table.sort, builder: (column) => column);

  GeneratedColumn<String> get ctaLabel =>
      $composableBuilder(column: $table.ctaLabel, builder: (column) => column);

  GeneratedColumn<String> get ctaUrl =>
      $composableBuilder(column: $table.ctaUrl, builder: (column) => column);

  GeneratedColumn<bool> get registrationEnabled => $composableBuilder(
    column: $table.registrationEnabled,
    builder: (column) => column,
  );

  GeneratedColumn<int> get registrationCapacity => $composableBuilder(
    column: $table.registrationCapacity,
    builder: (column) => column,
  );

  GeneratedColumn<DateTime> get registrationDeadline => $composableBuilder(
    column: $table.registrationDeadline,
    builder: (column) => column,
  );

  GeneratedColumn<bool> get registrationAllowCancellation => $composableBuilder(
    column: $table.registrationAllowCancellation,
    builder: (column) => column,
  );

  GeneratedColumn<int> get registrationMaxPartySize => $composableBuilder(
    column: $table.registrationMaxPartySize,
    builder: (column) => column,
  );

  GeneratedColumn<DateTime> get updatedAt =>
      $composableBuilder(column: $table.updatedAt, builder: (column) => column);
}

class $$LocalLifePostsTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $LocalLifePostsTable,
          LocalLifePost,
          $$LocalLifePostsTableFilterComposer,
          $$LocalLifePostsTableOrderingComposer,
          $$LocalLifePostsTableAnnotationComposer,
          $$LocalLifePostsTableCreateCompanionBuilder,
          $$LocalLifePostsTableUpdateCompanionBuilder,
          (
            LocalLifePost,
            BaseReferences<_$AppDatabase, $LocalLifePostsTable, LocalLifePost>,
          ),
          LocalLifePost,
          PrefetchHooks Function()
        > {
  $$LocalLifePostsTableTableManager(
    _$AppDatabase db,
    $LocalLifePostsTable table,
  ) : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$LocalLifePostsTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$LocalLifePostsTableOrderingComposer($db: db, $table: table),
          createComputedFieldComposer: () =>
              $$LocalLifePostsTableAnnotationComposer($db: db, $table: table),
          updateCompanionCallback:
              ({
                Value<String> id = const Value.absent(),
                Value<String> type = const Value.absent(),
                Value<String> title = const Value.absent(),
                Value<String> body = const Value.absent(),
                Value<String> meta = const Value.absent(),
                Value<String> iconName = const Value.absent(),
                Value<DateTime?> startsAt = const Value.absent(),
                Value<DateTime?> endsAt = const Value.absent(),
                Value<String> visibility = const Value.absent(),
                Value<String> status = const Value.absent(),
                Value<String?> imageUrl = const Value.absent(),
                Value<int> sort = const Value.absent(),
                Value<String?> ctaLabel = const Value.absent(),
                Value<String?> ctaUrl = const Value.absent(),
                Value<bool> registrationEnabled = const Value.absent(),
                Value<int?> registrationCapacity = const Value.absent(),
                Value<DateTime?> registrationDeadline = const Value.absent(),
                Value<bool> registrationAllowCancellation =
                    const Value.absent(),
                Value<int> registrationMaxPartySize = const Value.absent(),
                Value<DateTime> updatedAt = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => LocalLifePostsCompanion(
                id: id,
                type: type,
                title: title,
                body: body,
                meta: meta,
                iconName: iconName,
                startsAt: startsAt,
                endsAt: endsAt,
                visibility: visibility,
                status: status,
                imageUrl: imageUrl,
                sort: sort,
                ctaLabel: ctaLabel,
                ctaUrl: ctaUrl,
                registrationEnabled: registrationEnabled,
                registrationCapacity: registrationCapacity,
                registrationDeadline: registrationDeadline,
                registrationAllowCancellation: registrationAllowCancellation,
                registrationMaxPartySize: registrationMaxPartySize,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String id,
                required String type,
                required String title,
                required String body,
                Value<String> meta = const Value.absent(),
                Value<String> iconName = const Value.absent(),
                Value<DateTime?> startsAt = const Value.absent(),
                Value<DateTime?> endsAt = const Value.absent(),
                required String visibility,
                Value<String> status = const Value.absent(),
                Value<String?> imageUrl = const Value.absent(),
                Value<int> sort = const Value.absent(),
                Value<String?> ctaLabel = const Value.absent(),
                Value<String?> ctaUrl = const Value.absent(),
                Value<bool> registrationEnabled = const Value.absent(),
                Value<int?> registrationCapacity = const Value.absent(),
                Value<DateTime?> registrationDeadline = const Value.absent(),
                Value<bool> registrationAllowCancellation =
                    const Value.absent(),
                Value<int> registrationMaxPartySize = const Value.absent(),
                required DateTime updatedAt,
                Value<int> rowid = const Value.absent(),
              }) => LocalLifePostsCompanion.insert(
                id: id,
                type: type,
                title: title,
                body: body,
                meta: meta,
                iconName: iconName,
                startsAt: startsAt,
                endsAt: endsAt,
                visibility: visibility,
                status: status,
                imageUrl: imageUrl,
                sort: sort,
                ctaLabel: ctaLabel,
                ctaUrl: ctaUrl,
                registrationEnabled: registrationEnabled,
                registrationCapacity: registrationCapacity,
                registrationDeadline: registrationDeadline,
                registrationAllowCancellation: registrationAllowCancellation,
                registrationMaxPartySize: registrationMaxPartySize,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$LocalLifePostsTable, LocalLifePost>(table),
                  BaseReferences<
                    _$AppDatabase,
                    $LocalLifePostsTable,
                    LocalLifePost
                  >(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: null,
        ),
      );
}

typedef $$LocalLifePostsTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $LocalLifePostsTable,
      LocalLifePost,
      $$LocalLifePostsTableFilterComposer,
      $$LocalLifePostsTableOrderingComposer,
      $$LocalLifePostsTableAnnotationComposer,
      $$LocalLifePostsTableCreateCompanionBuilder,
      $$LocalLifePostsTableUpdateCompanionBuilder,
      (
        LocalLifePost,
        BaseReferences<_$AppDatabase, $LocalLifePostsTable, LocalLifePost>,
      ),
      LocalLifePost,
      PrefetchHooks Function()
    >;
typedef $$ReadingProgressTableCreateCompanionBuilder =
    ReadingProgressCompanion Function({
      required String accountKey,
      required String bookId,
      required int chapter,
      Value<String?> verseId,
      required DateTime updatedAt,
      Value<int> rowid,
    });
typedef $$ReadingProgressTableUpdateCompanionBuilder =
    ReadingProgressCompanion Function({
      Value<String> accountKey,
      Value<String> bookId,
      Value<int> chapter,
      Value<String?> verseId,
      Value<DateTime> updatedAt,
      Value<int> rowid,
    });

class $$ReadingProgressTableFilterComposer
    extends Composer<_$AppDatabase, $ReadingProgressTable> {
  $$ReadingProgressTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get bookId => $composableBuilder(
    column: $table.bookId,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<int> get chapter => $composableBuilder(
    column: $table.chapter,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnFilters(column),
  );
}

class $$ReadingProgressTableOrderingComposer
    extends Composer<_$AppDatabase, $ReadingProgressTable> {
  $$ReadingProgressTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get bookId => $composableBuilder(
    column: $table.bookId,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<int> get chapter => $composableBuilder(
    column: $table.chapter,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnOrderings(column),
  );
}

class $$ReadingProgressTableAnnotationComposer
    extends Composer<_$AppDatabase, $ReadingProgressTable> {
  $$ReadingProgressTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => column,
  );

  GeneratedColumn<String> get bookId =>
      $composableBuilder(column: $table.bookId, builder: (column) => column);

  GeneratedColumn<int> get chapter =>
      $composableBuilder(column: $table.chapter, builder: (column) => column);

  GeneratedColumn<String> get verseId =>
      $composableBuilder(column: $table.verseId, builder: (column) => column);

  GeneratedColumn<DateTime> get updatedAt =>
      $composableBuilder(column: $table.updatedAt, builder: (column) => column);
}

class $$ReadingProgressTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $ReadingProgressTable,
          ReadingProgressData,
          $$ReadingProgressTableFilterComposer,
          $$ReadingProgressTableOrderingComposer,
          $$ReadingProgressTableAnnotationComposer,
          $$ReadingProgressTableCreateCompanionBuilder,
          $$ReadingProgressTableUpdateCompanionBuilder,
          (
            ReadingProgressData,
            BaseReferences<
              _$AppDatabase,
              $ReadingProgressTable,
              ReadingProgressData
            >,
          ),
          ReadingProgressData,
          PrefetchHooks Function()
        > {
  $$ReadingProgressTableTableManager(
    _$AppDatabase db,
    $ReadingProgressTable table,
  ) : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$ReadingProgressTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$ReadingProgressTableOrderingComposer($db: db, $table: table),
          createComputedFieldComposer: () =>
              $$ReadingProgressTableAnnotationComposer($db: db, $table: table),
          updateCompanionCallback:
              ({
                Value<String> accountKey = const Value.absent(),
                Value<String> bookId = const Value.absent(),
                Value<int> chapter = const Value.absent(),
                Value<String?> verseId = const Value.absent(),
                Value<DateTime> updatedAt = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => ReadingProgressCompanion(
                accountKey: accountKey,
                bookId: bookId,
                chapter: chapter,
                verseId: verseId,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String accountKey,
                required String bookId,
                required int chapter,
                Value<String?> verseId = const Value.absent(),
                required DateTime updatedAt,
                Value<int> rowid = const Value.absent(),
              }) => ReadingProgressCompanion.insert(
                accountKey: accountKey,
                bookId: bookId,
                chapter: chapter,
                verseId: verseId,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$ReadingProgressTable, ReadingProgressData>(
                    table,
                  ),
                  BaseReferences<
                    _$AppDatabase,
                    $ReadingProgressTable,
                    ReadingProgressData
                  >(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: null,
        ),
      );
}

typedef $$ReadingProgressTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $ReadingProgressTable,
      ReadingProgressData,
      $$ReadingProgressTableFilterComposer,
      $$ReadingProgressTableOrderingComposer,
      $$ReadingProgressTableAnnotationComposer,
      $$ReadingProgressTableCreateCompanionBuilder,
      $$ReadingProgressTableUpdateCompanionBuilder,
      (
        ReadingProgressData,
        BaseReferences<
          _$AppDatabase,
          $ReadingProgressTable,
          ReadingProgressData
        >,
      ),
      ReadingProgressData,
      PrefetchHooks Function()
    >;
typedef $$StudyNotesTableCreateCompanionBuilder = StudyNotesCompanion Function({
  required String accountKey,
  required String verseId,
  required String noteText,
  Value<String?> highlightColor,
  required DateTime updatedAt,
  Value<int> rowid,
});
typedef $$StudyNotesTableUpdateCompanionBuilder = StudyNotesCompanion Function({
  Value<String> accountKey,
  Value<String> verseId,
  Value<String> noteText,
  Value<String?> highlightColor,
  Value<DateTime> updatedAt,
  Value<int> rowid,
});

class $$StudyNotesTableFilterComposer
    extends Composer<_$AppDatabase, $StudyNotesTable> {
  $$StudyNotesTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get noteText => $composableBuilder(
    column: $table.noteText,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get highlightColor => $composableBuilder(
    column: $table.highlightColor,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnFilters(column),
  );
}

class $$StudyNotesTableOrderingComposer
    extends Composer<_$AppDatabase, $StudyNotesTable> {
  $$StudyNotesTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get noteText => $composableBuilder(
    column: $table.noteText,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get highlightColor => $composableBuilder(
    column: $table.highlightColor,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnOrderings(column),
  );
}

class $$StudyNotesTableAnnotationComposer
    extends Composer<_$AppDatabase, $StudyNotesTable> {
  $$StudyNotesTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => column,
  );

  GeneratedColumn<String> get verseId =>
      $composableBuilder(column: $table.verseId, builder: (column) => column);

  GeneratedColumn<String> get noteText =>
      $composableBuilder(column: $table.noteText, builder: (column) => column);

  GeneratedColumn<String> get highlightColor => $composableBuilder(
    column: $table.highlightColor,
    builder: (column) => column,
  );

  GeneratedColumn<DateTime> get updatedAt =>
      $composableBuilder(column: $table.updatedAt, builder: (column) => column);
}

class $$StudyNotesTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $StudyNotesTable,
          StudyNote,
          $$StudyNotesTableFilterComposer,
          $$StudyNotesTableOrderingComposer,
          $$StudyNotesTableAnnotationComposer,
          $$StudyNotesTableCreateCompanionBuilder,
          $$StudyNotesTableUpdateCompanionBuilder,
          (
            StudyNote,
            BaseReferences<_$AppDatabase, $StudyNotesTable, StudyNote>,
          ),
          StudyNote,
          PrefetchHooks Function()
        > {
  $$StudyNotesTableTableManager(_$AppDatabase db, $StudyNotesTable table)
    : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$StudyNotesTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$StudyNotesTableOrderingComposer($db: db, $table: table),
          createComputedFieldComposer: () =>
              $$StudyNotesTableAnnotationComposer($db: db, $table: table),
          updateCompanionCallback:
              ({
                Value<String> accountKey = const Value.absent(),
                Value<String> verseId = const Value.absent(),
                Value<String> noteText = const Value.absent(),
                Value<String?> highlightColor = const Value.absent(),
                Value<DateTime> updatedAt = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => StudyNotesCompanion(
                accountKey: accountKey,
                verseId: verseId,
                noteText: noteText,
                highlightColor: highlightColor,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String accountKey,
                required String verseId,
                required String noteText,
                Value<String?> highlightColor = const Value.absent(),
                required DateTime updatedAt,
                Value<int> rowid = const Value.absent(),
              }) => StudyNotesCompanion.insert(
                accountKey: accountKey,
                verseId: verseId,
                noteText: noteText,
                highlightColor: highlightColor,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$StudyNotesTable, StudyNote>(table),
                  BaseReferences<_$AppDatabase, $StudyNotesTable, StudyNote>(
                    db,
                    table,
                    e,
                  ),
                ),
              )
              .toList(),
          prefetchHooksCallback: null,
        ),
      );
}

typedef $$StudyNotesTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $StudyNotesTable,
      StudyNote,
      $$StudyNotesTableFilterComposer,
      $$StudyNotesTableOrderingComposer,
      $$StudyNotesTableAnnotationComposer,
      $$StudyNotesTableCreateCompanionBuilder,
      $$StudyNotesTableUpdateCompanionBuilder,
      (StudyNote, BaseReferences<_$AppDatabase, $StudyNotesTable, StudyNote>),
      StudyNote,
      PrefetchHooks Function()
    >;
typedef $$StudyBookmarksTableCreateCompanionBuilder =
    StudyBookmarksCompanion Function({
      required String accountKey,
      required String verseId,
      required DateTime updatedAt,
      Value<int> rowid,
    });
typedef $$StudyBookmarksTableUpdateCompanionBuilder =
    StudyBookmarksCompanion Function({
      Value<String> accountKey,
      Value<String> verseId,
      Value<DateTime> updatedAt,
      Value<int> rowid,
    });

class $$StudyBookmarksTableFilterComposer
    extends Composer<_$AppDatabase, $StudyBookmarksTable> {
  $$StudyBookmarksTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnFilters(column),
  );

  ColumnFilters<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnFilters(column),
  );
}

class $$StudyBookmarksTableOrderingComposer
    extends Composer<_$AppDatabase, $StudyBookmarksTable> {
  $$StudyBookmarksTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<String> get verseId => $composableBuilder(
    column: $table.verseId,
    builder: (column) => ColumnOrderings(column),
  );

  ColumnOrderings<DateTime> get updatedAt => $composableBuilder(
    column: $table.updatedAt,
    builder: (column) => ColumnOrderings(column),
  );
}

class $$StudyBookmarksTableAnnotationComposer
    extends Composer<_$AppDatabase, $StudyBookmarksTable> {
  $$StudyBookmarksTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<String> get accountKey => $composableBuilder(
    column: $table.accountKey,
    builder: (column) => column,
  );

  GeneratedColumn<String> get verseId =>
      $composableBuilder(column: $table.verseId, builder: (column) => column);

  GeneratedColumn<DateTime> get updatedAt =>
      $composableBuilder(column: $table.updatedAt, builder: (column) => column);
}

class $$StudyBookmarksTableTableManager
    extends
        RootTableManager<
          _$AppDatabase,
          $StudyBookmarksTable,
          StudyBookmark,
          $$StudyBookmarksTableFilterComposer,
          $$StudyBookmarksTableOrderingComposer,
          $$StudyBookmarksTableAnnotationComposer,
          $$StudyBookmarksTableCreateCompanionBuilder,
          $$StudyBookmarksTableUpdateCompanionBuilder,
          (
            StudyBookmark,
            BaseReferences<_$AppDatabase, $StudyBookmarksTable, StudyBookmark>,
          ),
          StudyBookmark,
          PrefetchHooks Function()
        > {
  $$StudyBookmarksTableTableManager(
    _$AppDatabase db,
    $StudyBookmarksTable table,
  ) : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () =>
              $$StudyBookmarksTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () =>
              $$StudyBookmarksTableOrderingComposer($db: db, $table: table),
          createComputedFieldComposer: () =>
              $$StudyBookmarksTableAnnotationComposer($db: db, $table: table),
          updateCompanionCallback:
              ({
                Value<String> accountKey = const Value.absent(),
                Value<String> verseId = const Value.absent(),
                Value<DateTime> updatedAt = const Value.absent(),
                Value<int> rowid = const Value.absent(),
              }) => StudyBookmarksCompanion(
                accountKey: accountKey,
                verseId: verseId,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          createCompanionCallback:
              ({
                required String accountKey,
                required String verseId,
                required DateTime updatedAt,
                Value<int> rowid = const Value.absent(),
              }) => StudyBookmarksCompanion.insert(
                accountKey: accountKey,
                verseId: verseId,
                updatedAt: updatedAt,
                rowid: rowid,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$StudyBookmarksTable, StudyBookmark>(table),
                  BaseReferences<
                    _$AppDatabase,
                    $StudyBookmarksTable,
                    StudyBookmark
                  >(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: null,
        ),
      );
}

typedef $$StudyBookmarksTableProcessedTableManager =
    ProcessedTableManager<
      _$AppDatabase,
      $StudyBookmarksTable,
      StudyBookmark,
      $$StudyBookmarksTableFilterComposer,
      $$StudyBookmarksTableOrderingComposer,
      $$StudyBookmarksTableAnnotationComposer,
      $$StudyBookmarksTableCreateCompanionBuilder,
      $$StudyBookmarksTableUpdateCompanionBuilder,
      (
        StudyBookmark,
        BaseReferences<_$AppDatabase, $StudyBookmarksTable, StudyBookmark>,
      ),
      StudyBookmark,
      PrefetchHooks Function()
    >;

class $AppDatabaseManager {
  final _$AppDatabase _db;
  $AppDatabaseManager(this._db);
  $$LocalSermonsTableTableManager get localSermons =>
      $$LocalSermonsTableTableManager(_db, _db.localSermons);
  $$LocalSermonTopicsTableTableManager get localSermonTopics =>
      $$LocalSermonTopicsTableTableManager(_db, _db.localSermonTopics);
  $$LocalSermonOutlinesTableTableManager get localSermonOutlines =>
      $$LocalSermonOutlinesTableTableManager(_db, _db.localSermonOutlines);
  $$LocalSermonReferencesTableTableManager get localSermonReferences =>
      $$LocalSermonReferencesTableTableManager(_db, _db.localSermonReferences);
  $$LocalSermonProgressTableTableManager get localSermonProgress =>
      $$LocalSermonProgressTableTableManager(_db, _db.localSermonProgress);
  $$LocalLifePostsTableTableManager get localLifePosts =>
      $$LocalLifePostsTableTableManager(_db, _db.localLifePosts);
  $$ReadingProgressTableTableManager get readingProgress =>
      $$ReadingProgressTableTableManager(_db, _db.readingProgress);
  $$StudyNotesTableTableManager get studyNotes =>
      $$StudyNotesTableTableManager(_db, _db.studyNotes);
  $$StudyBookmarksTableTableManager get studyBookmarks =>
      $$StudyBookmarksTableTableManager(_db, _db.studyBookmarks);
}
