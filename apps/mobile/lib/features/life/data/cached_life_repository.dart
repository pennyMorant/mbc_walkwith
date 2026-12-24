import '../../../core/api/api_error.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/localization/app_content_locale.dart';
import '../domain/life_post.dart';
import '../domain/life_post_list_request.dart';
import 'dto/life_post_dto.dart';
import 'life_cached_post_rules.dart';
import 'life_member_post_cache.dart';
import 'life_repository_contract.dart';
import 'local/life_local_data_source.dart';
import 'remote/life_remote_data_source.dart';

class CachedLifeRepository extends LifeRepository {
  CachedLifeRepository({
    required this.remoteDataSource,
    required this.localDataSource,
    required AppErrorReporter errorReporter,
    String Function() contentLocale = currentAppContentLocale,
  }) : _errorReporter = errorReporter,
       _contentLocale = contentLocale;

  final LifeRemoteDataSource remoteDataSource;
  final LifeLocalDataSource localDataSource;
  final AppErrorReporter _errorReporter;
  final _memberPosts = LifeMemberPostCache();

  /// The content locale requests are sent in now. A read answered after it
  /// changed is not cached: a later open or offline would show the old one.
  final String Function() _contentLocale;

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) async {
    final sentAt = _memberPosts.markRequest();
    final sentIn = _contentLocale();
    try {
      final postDtos = await remoteDataSource.fetchLifePosts(
        accessToken: session?.accessToken,
        request: request,
      );
      if (_contentLocale() == sentIn) {
        _memberPosts.rememberAll(session, postDtos, sentAt: sentAt);
        await _writeCacheBestEffort(() async {
          if (request.isComplete) {
            await localDataSource.replaceLifePosts(
              postDtos,
              request: request,
              // A guest's answer never lists members-only posts, so it says
              // nothing about them.
              covers: (post) => isCachedLifePostVisible(post, session),
            );
          } else {
            for (final post in postDtos) {
              await localDataSource.upsertLifePost(post);
            }
          }
        });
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
      final cached = await _listFallback(session, request);
      if (cached.isNotEmpty) {
        return cached;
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
    final sentIn = _contentLocale();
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
      await _keepRead(session, postDto, sentAt: sentAt, sentIn: sentIn);
      return postDto.toDomain();
    } on FormatException {
      rethrow;
    } catch (error, stack) {
      if (error is ApiError && isAuthoritativeLifePostMiss(error)) {
        _memberPosts.forget(session, postId);
        await localDataSource.deleteLifePost(postId);
        return null;
      }
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading a life post',
      );
      return _detailFallback(session, postId, error, stack);
    }
  }

  /// When the backend did not answer: the cached content this session may
  /// see, each post as this member last saw it.
  Future<List<LifePost>> _listFallback(
    MemberSession? session,
    LifePostListRequest request,
  ) async {
    final cachedDtos = await localDataSource.fetchLifePosts(request: request);
    return cachedDtos
        .where((post) => isCachedLifePostVisible(post, session))
        .map((post) => _memberPosts.postFor(session, post.id) ?? post)
        .map((post) => post.toDomain())
        .toList(growable: false);
  }

  /// When the backend did not answer: this member's last copy, otherwise
  /// visible cached content, otherwise [error]: null says the post is gone.
  Future<LifePost> _detailFallback(
    MemberSession? session,
    String postId,
    Object error,
    StackTrace stack,
  ) async {
    final memberPost = _memberPosts.postFor(session, postId);
    if (memberPost != null) return memberPost.toDomain();
    final cached = await localDataSource.fetchLifePostById(postId);
    if (isCachedLifePostVisible(cached, session)) return cached!.toDomain();
    Error.throwWithStackTrace(error, stack);
  }

  @override
  Future<LifePost?> getLatestBulletin({
    MemberSession? session,
    required LifePostListRequest request,
  }) async {
    final sentAt = _memberPosts.markRequest();
    final sentIn = _contentLocale();
    try {
      final postDto = await remoteDataSource.fetchLatestBulletin(
        accessToken: session?.accessToken,
        request: request,
      );
      if (postDto == null) return null;
      await _keepRead(session, postDto, sentAt: sentAt, sentIn: sentIn);
      return postDto.toDomain();
    } on FormatException {
      rethrow;
    } catch (error, stack) {
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading the latest bulletin',
      );
      final cached = selectLatestLifeBulletin(
        await _listFallback(session, request),
      );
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
  }) => _applyRegistration(
    session,
    remoteDataSource.registerForEvent(
      postId,
      session.accessToken,
      partySize: partySize,
      note: note,
    ),
  );

  @override
  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) => _applyRegistration(
    session,
    remoteDataSource.updateEventRegistration(
      postId,
      session.accessToken,
      partySize: partySize,
      note: note,
    ),
  );

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) => _applyRegistration(
    session,
    remoteDataSource.cancelEventRegistration(postId, session.accessToken),
  );

  @override
  Future<LifePost> checkInEventRegistration(
    String postId,
    MemberSession session,
  ) => _applyRegistration(
    session,
    remoteDataSource.checkInEventRegistration(postId, session.accessToken),
  );

  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) => _applyRegistration(
    session,
    remoteDataSource.checkInEventRegistrationWithCode(
      code,
      session.accessToken,
    ),
  );

  /// A registration answer replaces the member's copy (see
  /// [LifeMemberPostCache]) and refreshes the offline content.
  Future<LifePost> _applyRegistration(
    MemberSession session,
    Future<LifePostDto> change,
  ) async {
    final postDto = await change;
    _memberPosts.rememberRegistration(session, postDto);
    await _cacheContentBestEffort(postDto);
    return postDto.toDomain();
  }

  /// Caches a post read in [sentIn], unless the content locale changed.
  Future<void> _keepRead(
    MemberSession? session,
    LifePostDto post, {
    required int sentAt,
    required String sentIn,
  }) async {
    if (_contentLocale() != sentIn) return;
    _memberPosts.remember(session, post, sentAt: sentAt);
    await _cacheContentBestEffort(post);
  }

  Future<void> _cacheContentBestEffort(LifePostDto post) {
    return _writeCacheBestEffort(() => localDataSource.upsertLifePost(post));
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
