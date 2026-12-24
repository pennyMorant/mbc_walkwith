import 'package:drift/drift.dart';

import '../../../../core/database/app_database.dart';
import '../../../../shared/utils/date_period.dart';
import '../../domain/life_post_list_request.dart';
import '../dto/life_post_dto.dart';

/// The offline Life content cache. It keeps each post's content and its
/// registration settings, which are the same for everyone, but never a
/// registration summary: spots and member state stay online-only.
class LifeLocalDataSource {
  const LifeLocalDataSource({required this.database});

  final AppDatabase database;

  Future<List<LifePostDto>> fetchLifePosts({
    LifePostListRequest request = const LifePostListRequest(),
  }) async {
    final query = database.select(database.localLifePosts)
      ..orderBy([
        (post) => OrderingTerm.desc(post.sort),
        (post) => OrderingTerm.desc(post.startsAt),
        (post) => OrderingTerm.desc(post.updatedAt),
      ]);
    final posts = await query.get();
    final matches = posts
        .map(_postFromRow)
        .where((post) => _matchesRequest(post, request))
        .skip(request.offset);
    return (request.loadAll ? matches : matches.take(request.limit)).toList(
      growable: false,
    );
  }

  Future<LifePostDto?> fetchLifePostById(String postId) async {
    final query = database.select(database.localLifePosts)
      ..where((post) => post.id.equals(postId))
      ..limit(1);
    final post = await query.getSingleOrNull();
    return post == null ? null : _postFromRow(post);
  }

  Future<void> deleteLifePost(String postId) async {
    await (database.delete(
      database.localLifePosts,
    )..where((post) => post.id.equals(postId))).go();
  }

  /// Keeps [posts], the complete answer to [request], and removes the cached
  /// posts of that period it lacks: they were deleted, unpublished or moved.
  /// Other periods stay, and so does any post [covers] says the answer could
  /// not have listed.
  Future<void> replaceLifePosts(
    List<LifePostDto> posts, {
    LifePostListRequest request = const LifePostListRequest(),
    bool Function(LifePostDto post)? covers,
  }) async {
    final now = DateTime.now().toUtc();
    final answered = {for (final post in posts) post.id};

    await database.transaction(() async {
      final cached = await database.select(database.localLifePosts).get();
      final gone = [
        for (final post in cached.map(_postFromRow))
          if (!answered.contains(post.id) &&
              _matchesRequest(post, request) &&
              (covers == null || covers(post)))
            post.id,
      ];
      for (final id in gone) {
        await deleteLifePost(id);
      }
      for (final post in posts) {
        await _insertLifePost(post, now);
      }
    });
  }

  Future<void> upsertLifePost(LifePostDto post) async {
    await _insertLifePost(post, DateTime.now().toUtc());
  }

  Future<void> _insertLifePost(
    LifePostDto post,
    DateTime fallbackUpdatedAt,
  ) async {
    final companion = LocalLifePostsCompanion.insert(
      id: post.id,
      type: lifePostTypeWire.wireName(post.type),
      title: post.title,
      body: post.body,
      meta: Value(post.meta),
      iconName: Value(post.iconName),
      startsAt: Value(_dateFromString(post.startsAt)),
      endsAt: Value(_dateFromString(post.endsAt)),
      visibility: visibilityLevelWire.wireName(post.visibility),
      status: Value(lifePostStatusWire.wireName(post.status)),
      imageUrl: Value(post.imageUrl),
      sort: Value(post.sort),
      ctaLabel: Value(post.ctaLabel),
      ctaUrl: Value(post.ctaUrl),
      registrationEnabled: Value(post.registrationEnabled),
      registrationCapacity: Value(post.registrationCapacity),
      registrationDeadline: Value(_dateFromString(post.registrationDeadline)),
      registrationAllowCancellation: Value(post.registrationAllowCancellation),
      registrationMaxPartySize: Value(post.registrationMaxPartySize),
      updatedAt: _dateFromString(post.updatedAt) ?? fallbackUpdatedAt,
    );
    await database
        .into(database.localLifePosts)
        .insert(companion, mode: InsertMode.insertOrReplace);
  }
}

LifePostDto _postFromRow(LocalLifePost post) {
  final startsAt = post.startsAt?.toIso8601String();
  return LifePostDto(
    id: post.id,
    type: lifePostTypeWire.parse(post.type, field: 'type'),
    title: post.title,
    body: post.body,
    meta: post.meta.isNotEmpty ? post.meta : _metaFromDate(post.startsAt),
    iconName: post.iconName,
    startsAt: startsAt,
    endsAt: post.endsAt?.toIso8601String(),
    visibility: visibilityLevelWire.parse(post.visibility, field: 'visibility'),
    status: lifePostStatusWire.parse(post.status, field: 'status'),
    imageUrl: post.imageUrl,
    sort: post.sort,
    ctaLabel: post.ctaLabel,
    ctaUrl: post.ctaUrl,
    registrationEnabled: post.registrationEnabled,
    registrationCapacity: post.registrationCapacity,
    registrationDeadline: post.registrationDeadline?.toIso8601String(),
    registrationAllowCancellation: post.registrationAllowCancellation,
    registrationMaxPartySize: post.registrationMaxPartySize,
    // No registration summary: spots and the member's registration are only
    // known online.
    updatedAt: post.updatedAt.toIso8601String(),
    isRead: true,
  );
}

DateTime? _dateFromString(String? value) {
  return value == null ? null : DateTime.tryParse(value)?.toUtc();
}

String _metaFromDate(DateTime? value) {
  return value?.toLocal().toString().split('.').first ?? '';
}

bool _matchesRequest(LifePostDto post, LifePostListRequest request) {
  final query = request.query?.trim().toLowerCase();
  if (query != null && query.isNotEmpty) {
    final haystack = [
      post.title,
      post.body,
      post.meta,
      lifePostTypeWire.wireName(post.type),
    ].join(' ').toLowerCase();
    if (!haystack.contains(query)) {
      return false;
    }
  }

  return dateRangeTouches(
    startsAt: _dateFromString(post.startsAt) ?? _dateFromString(post.updatedAt),
    endsAt: _dateFromString(post.endsAt),
    from: request.from,
    to: request.to,
  );
}
