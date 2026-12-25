import '../../../../core/api/api_client.dart';
import '../../../../core/api/list_pages.dart';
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
      return readEveryListPage(
        fetchPage: (cursor) => _fetchLifePostPage(accessToken, request, cursor),
        readItems: _readLifePostPage,
        idOf: (post) => post.id,
      );
    }
    return _readLifePostPage(
      await _fetchLifePostPage(accessToken, request, null),
    );
  }

  Future<Map<String, Object?>> _fetchLifePostPage(
    String? accessToken,
    LifePostListRequest request,
    String? cursor,
  ) {
    final query = Uri(
      queryParameters: {...request.toQueryParameters(), 'cursor': ?cursor},
    ).query;
    return accessToken == null
        ? apiClient.getJsonMap('/life/posts?$query')
        : apiClient.getJsonMapWithBearer(
            '/member/life/posts?$query',
            accessToken,
          );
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

List<LifePostDto> _readLifePostPage(Map<String, Object?> response) {
  final data = response['data'];
  if (data is! Map<String, Object?>) {
    throw const FormatException('Life post list data must be an object.');
  }
  return readLifePostObjectList(data['items'])
      .map(LifePostDto.fromJson)
      .toList();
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
