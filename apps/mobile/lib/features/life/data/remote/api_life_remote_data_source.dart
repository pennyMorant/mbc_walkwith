import '../../../../core/api/api_client.dart';
import '../../domain/life_post.dart';
import '../../domain/life_post_list_request.dart';
import '../dto/life_post_dto.dart';
import '../dto/life_post_json_reader.dart';
import 'life_remote_data_source.dart';

class ApiLifeRemoteDataSource extends LifeRemoteDataSource {
  const ApiLifeRemoteDataSource({required this.apiClient});

  final ApiClient apiClient;

  @override
  Future<List<LifePostDto>> fetchLifePosts({
    String? accessToken,
    LifePostListRequest request = const LifePostListRequest(),
  }) async {
    if (request.loadAll) {
      final posts = <LifePostDto>[];
      var offset = request.offset;
      while (true) {
        final page = await _fetchLifePostPage(
          accessToken: accessToken,
          request: request.page(offset),
        );
        posts.addAll(page);
        if (page.length < request.limit) return posts;
        offset += page.length;
      }
    }
    return _fetchLifePostPage(accessToken: accessToken, request: request);
  }

  Future<List<LifePostDto>> _fetchLifePostPage({
    String? accessToken,
    required LifePostListRequest request,
  }) async {
    final query = Uri(queryParameters: request.toQueryParameters()).query;
    final querySuffix = query.isEmpty ? '' : '?$query';
    final path = accessToken == null
        ? '/life/posts$querySuffix'
        : '/member/life/posts$querySuffix';
    final response = accessToken == null
        ? await apiClient.getJsonMap(path)
        : await apiClient.getJsonMapWithBearer(path, accessToken);
    final data = response['data'];
    return readLifePostObjectList(data).map(LifePostDto.fromJson).toList();
  }

  @override
  Future<LifePostDto?> fetchLifePostById(
    String postId, {
    String? accessToken,
  }) async {
    final encodedPostId = _lifePostPathSegment(postId);
    final response = accessToken == null
        ? await apiClient.getJsonMap('/life/posts/$encodedPostId')
        : await apiClient.getJsonMapWithBearer(
            '/member/life/posts/$encodedPostId',
            accessToken,
          );
    final data = response['data'];
    if (data is! Map<String, Object?>) {
      throw const FormatException('Life post response data must be an object.');
    }
    return LifePostDto.fromJson(data);
  }

  @override
  Future<LifePostDto?> fetchLatestBulletin({
    String? accessToken,
    required LifePostListRequest request,
  }) async {
    final parameters = request.toQueryParameters();
    final query = Uri(
      queryParameters: {'from': parameters['from'], 'to': parameters['to']},
    ).query;
    final path = accessToken == null
        ? '/life/bulletin/latest?$query'
        : '/member/life/bulletin/latest?$query';
    final response = accessToken == null
        ? await apiClient.getJsonMap(path)
        : await apiClient.getJsonMapWithBearer(path, accessToken);
    final data = response['data'];
    if (data == null) return null;
    if (data is! Map<String, Object?>) {
      throw const FormatException(
        'Latest bulletin response data must be an object or null.',
      );
    }
    return LifePostDto.fromJson(data);
  }

  @override
  Future<LifePostDto> markLifePostRead(
    String postId,
    String accessToken,
  ) async {
    final encodedPostId = _lifePostPathSegment(postId);
    final response = await apiClient.postJsonMapWithBearer(
      '/member/life/posts/$encodedPostId/read',
      const {},
      accessToken,
    );
    final data = response['data'];
    if (data is! Map<String, Object?>) {
      throw const FormatException('Life post response data must be an object.');
    }
    return LifePostDto.fromJson(data);
  }

  @override
  Future<LifePostDto> registerForEvent(
    String postId,
    String accessToken, {
    required int partySize,
    String? note,
  }) async {
    final encodedPostId = _lifePostPathSegment(postId);
    final response = await apiClient.postJsonMapWithBearer(
      '/member/life/posts/$encodedPostId/register',
      {
        'partySize': partySize,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      },
      accessToken,
    );
    final data = response['data'];
    if (data is! Map<String, Object?>) {
      throw const FormatException('Life post response data must be an object.');
    }
    return LifePostDto.fromJson(data);
  }

  @override
  Future<LifePostDto> updateEventRegistration(
    String postId,
    String accessToken, {
    required int partySize,
    String? note,
  }) async {
    final encodedPostId = _lifePostPathSegment(postId);
    final response = await apiClient.patchJsonMapWithBearer(
      '/member/life/posts/$encodedPostId/registration',
      {
        'partySize': partySize,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      },
      accessToken,
    );
    final data = response['data'];
    if (data is! Map<String, Object?>) {
      throw const FormatException('Life post response data must be an object.');
    }
    return LifePostDto.fromJson(data);
  }

  @override
  Future<LifePostDto> cancelEventRegistration(
    String postId,
    String accessToken,
  ) async {
    final encodedPostId = _lifePostPathSegment(postId);
    final response = await apiClient.postJsonMapWithBearer(
      '/member/life/posts/$encodedPostId/registration/cancel',
      const {},
      accessToken,
    );
    final data = response['data'];
    if (data is! Map<String, Object?>) {
      throw const FormatException('Life post response data must be an object.');
    }
    return LifePostDto.fromJson(data);
  }

  @override
  Future<LifePostDto> checkInEventRegistration(
    String postId,
    String accessToken,
  ) async {
    final encodedPostId = _lifePostPathSegment(postId);
    final response = await apiClient.postJsonMapWithBearer(
      '/member/life/posts/$encodedPostId/registration/check-in',
      const {},
      accessToken,
    );
    final data = response['data'];
    if (data is! Map<String, Object?>) {
      throw const FormatException('Life post response data must be an object.');
    }
    return _checkedInPost(LifePostDto.fromJson(data));
  }

  @override
  Future<LifePostDto> checkInEventRegistrationWithCode(
    String code,
    String accessToken,
  ) async {
    final response = await apiClient.postJsonMapWithBearer(
      '/member/life/check-in-code',
      {'code': code},
      accessToken,
    );
    final data = response['data'];
    final post = data is Map<String, Object?> ? data['post'] : null;
    final registration = data is Map<String, Object?>
        ? data['registration']
        : null;
    if (post is! Map<String, Object?>) {
      throw const FormatException(
        'Event check-in response post must be an object.',
      );
    }
    final checkedIn = _checkedInPost(LifePostDto.fromJson(post));
    if (registration is! Map<String, Object?> ||
        registration['lifePostId'] != checkedIn.id ||
        registration['status'] != 'checked_in') {
      throw const FormatException(
        'Event check-in response registration must be the post\'s and '
        'checked in.',
      );
    }
    return checkedIn;
  }
}

/// A check-in the App reports as done must be one the response shows: the
/// member's registration on the returned post is checked in.
LifePostDto _checkedInPost(LifePostDto post) {
  if (post.registrationSummary?.myRegistrationStatus !=
      EventRegistrationStatus.checkedIn) {
    throw const FormatException(
      'Event check-in response must show the member checked in.',
    );
  }
  return post;
}

String _lifePostPathSegment(String postId) => Uri.encodeComponent(postId);
