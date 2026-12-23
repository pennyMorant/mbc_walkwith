import '../../../core/api/api_error.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_session_repository.dart';
import '../domain/life_post.dart';
import '../domain/life_post_list_request.dart';
import 'dto/life_post_dto.dart';
import 'life_member_post_cache.dart';
import 'life_repository_contract.dart';
import 'local/life_local_data_source.dart';
import 'remote/life_remote_data_source.dart';

class CachedLifeRepository extends LifeRepository {
  CachedLifeRepository({
    required this.remoteDataSource,
    required this.localDataSource,
    required AppErrorReporter errorReporter,
  }) : _errorReporter = errorReporter;

  final LifeRemoteDataSource remoteDataSource;
  final LifeLocalDataSource localDataSource;
  final AppErrorReporter _errorReporter;
  final _memberPosts = LifeMemberPostCache();

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) async {
    final sentAt = _memberPosts.markRequest();
    try {
      final postDtos = await remoteDataSource.fetchLifePosts(
        accessToken: session?.accessToken,
        request: request,
      );
      _memberPosts.rememberAll(session, postDtos, sentAt: sentAt);
      if (request.canReplaceCache) {
        await _replaceContentCacheBestEffort(postDtos);
      } else {
        await _cacheContentPageBestEffort(postDtos);
      }
      return postDtos.map((post) => post.toDomain()).toList();
    } on FormatException {
      rethrow;
    } catch (error, stack) {
      // Offline or a failing backend falls back to the cache below; anything
      // else is reported even when the cache can stand in.
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading life posts',
      );
      if (request.memberStateRequired) {
        rethrow;
      }
      final cachedDtos = await localDataSource.fetchLifePosts(request: request);
      final visibleCachedDtos = cachedDtos
          .where((post) => _isVisibleForSession(post, session))
          .map((post) => _memberPosts.postFor(session, post.id) ?? post)
          .toList(growable: false);
      if (visibleCachedDtos.isNotEmpty) {
        return visibleCachedDtos.map((post) => post.toDomain()).toList();
      }
      rethrow;
    }
  }

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async {
    final sentAt = _memberPosts.markRequest();
    try {
      final postDto = await remoteDataSource.fetchLifePostById(
        postId,
        accessToken: session?.accessToken,
      );
      if (postDto == null) {
        _memberPosts.forget(session, postId);
        await localDataSource.deleteLifePost(postId);
        return null;
      }
      _memberPosts.remember(session, postDto, sentAt: sentAt);
      await _cacheContentBestEffort(postDto);
      return postDto.toDomain();
    } on FormatException {
      rethrow;
    } on ApiError catch (error) {
      if (_isAuthoritativeLifePostMiss(error)) {
        _memberPosts.forget(session, postId);
        await localDataSource.deleteLifePost(postId);
        return null;
      }
      final memberPost = _memberPosts.postFor(session, postId);
      if (memberPost != null) {
        return memberPost.toDomain();
      }
      final cachedDto = await localDataSource.fetchLifePostById(postId);
      if (!_isVisibleForSession(cachedDto, session)) {
        return null;
      }
      return cachedDto?.toDomain();
    } catch (error, stack) {
      // ApiError is handled above, so this is never the backend's answer.
      _errorReporter.report(error, stack, context: 'loading a life post');
      final memberPost = _memberPosts.postFor(session, postId);
      if (memberPost != null) {
        return memberPost.toDomain();
      }
      final cachedDto = await localDataSource.fetchLifePostById(postId);
      if (!_isVisibleForSession(cachedDto, session)) {
        return null;
      }
      return cachedDto?.toDomain();
    }
  }

  @override
  Future<LifePost?> getLatestBulletin({
    MemberSession? session,
    required LifePostListRequest request,
  }) async {
    final sentAt = _memberPosts.markRequest();
    try {
      final postDto = await remoteDataSource.fetchLatestBulletin(
        accessToken: session?.accessToken,
        request: request,
      );
      if (postDto == null) return null;
      _memberPosts.remember(session, postDto, sentAt: sentAt);
      await _cacheContentBestEffort(postDto);
      return postDto.toDomain();
    } on FormatException {
      rethrow;
    } catch (error, stack) {
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading the latest bulletin',
      );
      final cachedDtos = await localDataSource.fetchLifePosts(request: request);
      final visiblePosts = cachedDtos
          .where((post) => _isVisibleForSession(post, session))
          .map((post) => _memberPosts.postFor(session, post.id) ?? post)
          .map((post) => post.toDomain());
      final cached = selectLatestLifeBulletin(visiblePosts);
      if (cached == null) {
        // Nothing cached is not "no bulletin this week": the backend never
        // answered, so the failure shows.
        rethrow;
      }
      return cached;
    }
  }

  @override
  Future<LifePost> markLifePostRead(
    String postId,
    MemberSession session,
  ) async {
    // A read receipt changes no registration, so it is kept like a read.
    final sentAt = _memberPosts.markRequest();
    final postDto = await remoteDataSource.markLifePostRead(
      postId,
      session.accessToken,
    );
    _memberPosts.remember(session, postDto, sentAt: sentAt);
    await _cacheContentBestEffort(postDto);
    return postDto.toDomain();
  }

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async {
    final postDto = await remoteDataSource.registerForEvent(
      postId,
      session.accessToken,
      partySize: partySize,
      note: note,
    );
    _memberPosts.rememberRegistration(session, postDto);
    await _cacheContentBestEffort(postDto);
    return postDto.toDomain();
  }

  @override
  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async {
    final postDto = await remoteDataSource.updateEventRegistration(
      postId,
      session.accessToken,
      partySize: partySize,
      note: note,
    );
    _memberPosts.rememberRegistration(session, postDto);
    await _cacheContentBestEffort(postDto);
    return postDto.toDomain();
  }

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) async {
    final postDto = await remoteDataSource.cancelEventRegistration(
      postId,
      session.accessToken,
    );
    _memberPosts.rememberRegistration(session, postDto);
    await _cacheContentBestEffort(postDto);
    return postDto.toDomain();
  }

  @override
  Future<LifePost> checkInEventRegistration(
    String postId,
    MemberSession session,
  ) async {
    final postDto = await remoteDataSource.checkInEventRegistration(
      postId,
      session.accessToken,
    );
    _memberPosts.rememberRegistration(session, postDto);
    await _cacheContentBestEffort(postDto);
    return postDto.toDomain();
  }

  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) async {
    final postDto = await remoteDataSource.checkInEventRegistrationWithCode(
      code,
      session.accessToken,
    );
    _memberPosts.rememberRegistration(session, postDto);
    await _cacheContentBestEffort(postDto);
    return postDto.toDomain();
  }

  Future<void> _replaceContentCacheBestEffort(List<LifePostDto> posts) {
    return _writeCacheBestEffort(() => localDataSource.replaceLifePosts(posts));
  }

  Future<void> _cacheContentBestEffort(LifePostDto post) {
    return _writeCacheBestEffort(() => localDataSource.upsertLifePost(post));
  }

  Future<void> _cacheContentPageBestEffort(List<LifePostDto> posts) {
    return _writeCacheBestEffort(() async {
      for (final post in posts) {
        await localDataSource.upsertLifePost(post);
      }
    });
  }

  /// A failed offline-cache write cannot turn a valid server response into a
  /// failure: the member sees the response, and member state stays in the
  /// partitioned memory cache for this session. The write failing still
  /// means local storage broke, so it is reported.
  Future<void> _writeCacheBestEffort(Future<void> Function() write) async {
    try {
      await write();
    } catch (error, stack) {
      _errorReporter.report(
        error,
        stack,
        context: 'saving life posts for offline use',
      );
    }
  }
}

bool _isAuthoritativeLifePostMiss(ApiError error) {
  return error.isNotFound ||
      error.hasCode(const {'event_not_found', 'life_post_not_found'});
}

bool _isVisibleForSession(LifePostDto? post, MemberSession? session) {
  if (post == null || post.status != LifePostStatus.published) {
    return false;
  }
  return switch (post.visibility) {
    VisibilityLevel.public => true,
    VisibilityLevel.members => session != null,
    VisibilityLevel.group || VisibilityLevel.private => false,
  };
}
