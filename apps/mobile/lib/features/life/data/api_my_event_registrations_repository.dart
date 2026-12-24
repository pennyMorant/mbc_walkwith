import '../../../core/api/api_client.dart';
import '../../../core/identity/member_session_repository.dart';
import '../domain/life_post.dart';
import 'dto/life_post_dto.dart';
import 'dto/life_post_json_reader.dart';
import 'my_event_registrations_repository.dart';

class ApiMyEventRegistrationsRepository extends MyEventRegistrationsRepository {
  const ApiMyEventRegistrationsRepository({required this.apiClient});

  final ApiClient apiClient;

  /// The backend's largest page: a member's registrations are few, so the
  /// list usually comes in one request.
  static const pageSize = 100;

  /// Reads every page of the member's registrations, following
  /// `nextCursor`. An item that is not the member's active registration, or
  /// a cursor that does not move on, is a contract failure.
  @override
  Future<List<LifePost>> getMyEventRegistrations(MemberSession session) async {
    final posts = <LifePost>[];
    String? cursor;
    do {
      final query = Uri(
        queryParameters: {
          'limit': '$pageSize',
          if (cursor != null) 'cursor': cursor,
        },
      ).query;
      final response = await apiClient.getJsonMapWithBearer(
        '/me/event-registrations?$query',
        session.accessToken,
      );
      final data = response['data'];
      if (data is! Map<String, Object?>) {
        throw const FormatException(
          'Event registrations response data must be an object.',
        );
      }
      posts.addAll(
        readLifePostObjectList(data['items'])
            .map(LifePostDto.fromJson)
            .map(_registeredPost),
      );
      final next = readNullableLifePostString(data, 'nextCursor');
      if (next != null && next == cursor) {
        throw const FormatException(
          'Event registrations nextCursor must move to the next page.',
        );
      }
      cursor = next;
    } while (cursor != null);
    return posts;
  }
}

LifePost _registeredPost(LifePostDto dto) {
  final post = dto.toDomain();
  if (!(post.registrationSummary?.isRegistered ?? false)) {
    throw const FormatException(
      'Each event registration must carry the member\'s active registration.',
    );
  }
  return post;
}
