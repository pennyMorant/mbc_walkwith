import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/localization/app_content_locale.dart';
import '../domain/life_post.dart';
import 'api_my_event_registrations_repository.dart';
import 'life_repository.dart';
import 'mock_my_event_registrations_repository.dart';

export 'api_my_event_registrations_repository.dart';
export 'mock_my_event_registrations_repository.dart';

/// The signed-in member's own event registrations, read from the backend's
/// list of them (`GET /me/event-registrations`), not filtered out of the
/// Life posts.
abstract class MyEventRegistrationsRepository {
  const MyEventRegistrationsRepository();

  /// The member's active registrations (confirmed or checked in) in the
  /// backend's order, newest event first: each is the post as the member
  /// reads it, in the App's content language, with their registration in
  /// [LifePost.registrationSummary]. Nothing is cached: without an answer
  /// it throws.
  Future<List<LifePost>> getMyEventRegistrations(MemberSession session);
}

final myEventRegistrationsRepositoryProvider =
    Provider<MyEventRegistrationsRepository>((ref) {
      final config = ref.watch(appConfigProvider);
      if (config.useMockRemoteData) {
        return MockMyEventRegistrationsRepository(
          ref.watch(lifeRemoteDataSourceProvider),
        );
      }
      return ApiMyEventRegistrationsRepository(
        apiClient: ref.watch(apiClientProvider),
      );
    });

/// The member's event registrations; none for a guest. Tagged with the
/// account it was loaded for, so screens read it with `memberStateFor` and
/// never show a previous member's list. Life registration actions refresh
/// it (`LifePostActions.refreshProjections`).
final myEventRegistrationsProvider =
    FutureProvider.autoDispose<MemberScoped<List<LifePost>>>((ref) {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(myEventRegistrationsRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async => session == null
            ? const <LifePost>[]
            : repository.getMyEventRegistrations(session),
      );
    });
