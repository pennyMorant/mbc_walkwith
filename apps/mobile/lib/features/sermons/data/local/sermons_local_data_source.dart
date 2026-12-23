import 'package:drift/drift.dart';

import '../../../../core/database/app_database.dart';
import '../../domain/sermon_list_request.dart';
import '../dto/sermon_discovery_facets_dto.dart';
import '../dto/sermon_dto.dart';
import '../sermon_progress_models.dart';
import 'sermon_cache_mapper.dart';
import 'sermon_cache_writer.dart';

class SermonsLocalDataSource {
  const SermonsLocalDataSource({required this.database});

  final AppDatabase database;

  Future<List<SermonDto>> fetchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async {
    final cleanTopic = request.topic?.trim().toLowerCase();
    Set<String>? topicSermonIds;
    if (cleanTopic != null && cleanTopic.isNotEmpty) {
      final topicRows = await (database.selectOnly(database.localSermonTopics)
            ..addColumns([database.localSermonTopics.sermonId])
            ..where(
              database.localSermonTopics.topic.lower().equals(cleanTopic),
            ))
          .get();
      topicSermonIds = topicRows
          .map((row) => row.read(database.localSermonTopics.sermonId))
          .whereType<String>()
          .toSet();
      if (topicSermonIds.isEmpty) {
        return const [];
      }
    }

    final sermonQuery = database.select(database.localSermons)
      ..where((sermon) {
        Expression<bool> predicate = const Constant(true);
        if (request.from != null) {
          predicate =
              predicate &
              sermon.sermonDate.isBiggerOrEqualValue(request.from!.toUtc());
        }
        if (request.to != null) {
          predicate =
              predicate &
              sermon.sermonDate.isSmallerThanValue(request.to!.toUtc());
        }
        final cleanSpeaker = request.speaker?.trim().toLowerCase();
        if (cleanSpeaker != null && cleanSpeaker.isNotEmpty) {
          predicate = predicate & sermon.speaker.lower().equals(cleanSpeaker);
        }
        final cleanSeries = request.series?.trim().toLowerCase();
        if (cleanSeries != null && cleanSeries.isNotEmpty) {
          predicate = predicate & sermon.series.lower().equals(cleanSeries);
        }
        if (topicSermonIds != null) {
          predicate = predicate & sermon.id.isIn(topicSermonIds);
        }
        return predicate;
      })
      ..orderBy([(sermon) => OrderingTerm.desc(sermon.sermonDate)]);

    final cleanQuery = request.query?.trim().toLowerCase();
    final hasTextQuery = cleanQuery != null && cleanQuery.isNotEmpty;
    if (!hasTextQuery) {
      sermonQuery.limit(request.limit, offset: request.offset);
    }

    final sermons = await sermonQuery.get();
    if (sermons.isEmpty) {
      return const [];
    }
    final mapped = await _loadSermons(sermons);
    if (!hasTextQuery) {
      return mapped;
    }

    return mapped
        .where((sermon) => matchesCachedSermon(sermon, request))
        .skip(request.offset)
        .take(request.limit)
        .toList(growable: false);
  }

  Future<SermonDto?> fetchSermonById(String sermonId) async {
    final row =
        await (database.select(database.localSermons)
              ..where((sermon) => sermon.id.equals(sermonId))
              ..limit(1))
            .getSingleOrNull();
    if (row == null) {
      return null;
    }
    return _loadSermon(row);
  }

  Future<void> deleteSermon(String sermonId) async {
    await database.transaction(() async {
      await (database.delete(
        database.localSermonReferences,
      )..where((reference) => reference.sermonId.equals(sermonId))).go();
      await (database.delete(
        database.localSermonOutlines,
      )..where((outline) => outline.sermonId.equals(sermonId))).go();
      await (database.delete(
        database.localSermonTopics,
      )..where((topic) => topic.sermonId.equals(sermonId))).go();
      await (database.delete(
        database.localSermons,
      )..where((sermon) => sermon.id.equals(sermonId))).go();
    });
  }

  Future<SermonDiscoveryFacetsDto> fetchDiscoveryFacets() async {
    final speakerRows = await (database.selectOnly(
      database.localSermons,
      distinct: true,
    )..addColumns([database.localSermons.speaker])).get();
    final seriesRows = await (database.selectOnly(
      database.localSermons,
      distinct: true,
    )..addColumns([database.localSermons.series])).get();
    final topicRows = await (database.selectOnly(
      database.localSermonTopics,
      distinct: true,
    )..addColumns([database.localSermonTopics.topic])).get();

    final speakers = _cleanSorted(
      speakerRows.map((row) => row.read(database.localSermons.speaker)),
    );
    final series = _cleanSorted(
      seriesRows.map((row) => row.read(database.localSermons.series)),
    );
    final topics = _cleanSorted(
      topicRows.map((row) => row.read(database.localSermonTopics.topic)),
    );

    return SermonDiscoveryFacetsDto(
      speakers: speakers,
      series: series,
      topics: topics,
    );
  }

  Future<List<SermonDto>> fetchRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async {
    final prefix = '$bookId.$chapter.';
    final matchedRefRows = await (database.selectOnly(
      database.localSermonReferences,
      distinct: true,
    )
          ..addColumns([database.localSermonReferences.sermonId])
          ..where(
            verseId != null && verseId.isNotEmpty
                ? database.localSermonReferences.verseId.equals(verseId) |
                      database.localSermonReferences.verseId.like('$prefix%')
                : database.localSermonReferences.verseId.like('$prefix%'),
          ))
        .get();
    final sermonIds = matchedRefRows
        .map((row) => row.read(database.localSermonReferences.sermonId))
        .whereType<String>()
        .toList(growable: false);
    if (sermonIds.isEmpty) {
      return const [];
    }

    final rows =
        await (database.select(database.localSermons)
              ..where((sermon) => sermon.id.isIn(sermonIds))
              ..orderBy([(sermon) => OrderingTerm.desc(sermon.sermonDate)]))
            .get();
    final sermons = await _loadSermons(rows);
    final scored =
        sermons
            .map(
              (sermon) => (
                sermon: sermon,
                score: cachedSermonRecommendationScore(
                  sermon,
                  bookId: bookId,
                  chapterPrefix: prefix,
                  verseId: verseId,
                ),
              ),
            )
            .where((entry) => entry.score > 0)
            .toList(growable: false)
          ..sort((a, b) {
            final scoreCompare = b.score.compareTo(a.score);
            if (scoreCompare != 0) {
              return scoreCompare;
            }
            return b.sermon.date.compareTo(a.sermon.date);
          });
    return scored.take(limit).map((entry) => entry.sermon).toList();
  }

  Future<void> cacheSermons(
    List<SermonDto> sermons, {
    DateTime? reconcileFrom,
    DateTime? reconcileTo,
  }) {
    return SermonCacheWriter(database: database).save(
      sermons,
      reconcileFrom: reconcileFrom,
      reconcileTo: reconcileTo,
    );
  }

  Future<SermonLocalProgress> fetchProgress({
    required String accountKey,
    required String sermonId,
  }) async {
    final row = await _progressQuery(accountKey, sermonId).getSingleOrNull();
    if (row == null) {
      return const SermonLocalProgress(position: Duration.zero);
    }
    return SermonLocalProgress(
      position: Duration(seconds: row.positionSeconds),
      updatedAt: row.updatedAt.toUtc(),
    );
  }

  Stream<Duration> watchProgress({
    required String accountKey,
    required String sermonId,
  }) {
    return _progressQuery(accountKey, sermonId)
        .watchSingleOrNull()
        .map(
          (row) => row == null
              ? Duration.zero
              : Duration(seconds: row.positionSeconds),
        )
        .distinct();
  }

  Future<void> upsertProgress({
    required String accountKey,
    required String sermonId,
    required int positionSeconds,
    required DateTime updatedAt,
  }) async {
    await database
        .into(database.localSermonProgress)
        .insertOnConflictUpdate(
          LocalSermonProgressCompanion.insert(
            accountKey: accountKey,
            sermonId: sermonId,
            positionSeconds: positionSeconds < 0 ? 0 : positionSeconds,
            updatedAt: updatedAt.toUtc(),
          ),
        );
  }

  Future<void> clearProgressPosition({
    required String accountKey,
    required String sermonId,
    required DateTime updatedAt,
  }) async {
    await upsertProgress(
      accountKey: accountKey,
      sermonId: sermonId,
      positionSeconds: 0,
      updatedAt: updatedAt,
    );
  }

  SingleOrNullSelectable<LocalSermonProgressEntry> _progressQuery(
    String accountKey,
    String sermonId,
  ) {
    return database.select(database.localSermonProgress)
      ..where((progress) => progress.accountKey.equals(accountKey))
      ..where((progress) => progress.sermonId.equals(sermonId))
      ..limit(1);
  }

  Future<List<SermonDto>> _loadSermons(List<LocalSermon> sermons) async {
    if (sermons.isEmpty) {
      return const [];
    }
    final sermonIds = sermons
        .map((sermon) => sermon.id)
        .toList(growable: false);
    final outlines =
        await (database.select(database.localSermonOutlines)
              ..where((outline) => outline.sermonId.isIn(sermonIds))
              ..orderBy([(outline) => OrderingTerm.asc(outline.position)]))
            .get();
    final references = await (database.select(
      database.localSermonReferences,
    )..where((reference) => reference.sermonId.isIn(sermonIds))).get();
    final topics =
        await (database.select(database.localSermonTopics)
              ..where((topic) => topic.sermonId.isIn(sermonIds))
              ..orderBy([(topic) => OrderingTerm.asc(topic.position)]))
            .get();
    return mapCachedSermons(sermons, outlines, topics, references);
  }

  Future<SermonDto> _loadSermon(LocalSermon sermon) async {
    return (await _loadSermons([sermon])).single;
  }
}

List<String> _cleanSorted(Iterable<String?> values) {
  final result =
      values
          .whereType<String>()
          .map((value) => value.trim())
          .where((value) => value.isNotEmpty)
          .toSet()
          .toList()
        ..sort();
  return result;
}
