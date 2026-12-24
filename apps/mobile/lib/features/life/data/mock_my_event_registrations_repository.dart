import '../../../core/identity/member_session_repository.dart';
import '../domain/life_post.dart';
import '../domain/life_post_list_request.dart';
import 'my_event_registrations_repository.dart';
import 'remote/life_remote_data_source.dart';

/// Local development only (`USE_MOCK_REMOTE_DATA`): stands in for the
/// backend's list with the mock Life backend's posts the member registered
/// for, newest event first, so registering in the mock shows up here.
class MockMyEventRegistrationsRepository
    extends MyEventRegistrationsRepository {
  const MockMyEventRegistrationsRepository(this._life);

  final LifeRemoteDataSource _life;

  @override
  Future<List<LifePost>> getMyEventRegistrations(MemberSession session) async {
    final posts = await _life.fetchLifePosts(
      accessToken: session.accessToken,
      request: const LifePostListRequest(limit: 100),
    );
    return posts
        .map((post) => post.toDomain())
        .where((post) => post.registrationSummary?.isRegistered ?? false)
        .toList()
      ..sort(
        (a, b) => (b.startsAt ?? b.updatedAt ?? DateTime(0)).compareTo(
          a.startsAt ?? a.updatedAt ?? DateTime(0),
        ),
      );
  }
}
