import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/database/app_database.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../core/localization/app_content_locale.dart';
import '../domain/life_post.dart';
import '../domain/life_post_list_request.dart';
import 'cached_life_repository.dart';
import 'life_repository_contract.dart';
import 'local/life_local_data_source.dart';
import 'remote/api_life_remote_data_source.dart';
import 'remote/life_remote_data_source.dart';
import 'remote/mock_life_remote_data_source.dart';

export 'cached_life_repository.dart';
export 'life_repository_contract.dart';

final lifeRemoteDataSourceProvider = Provider<LifeRemoteDataSource>((ref) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return MockLifeRemoteDataSource();
  }
  return ApiLifeRemoteDataSource(apiClient: ref.watch(apiClientProvider));
});

final lifeLocalDataSourceProvider = Provider<LifeLocalDataSource>((ref) {
  return LifeLocalDataSource(database: ref.watch(appDatabaseProvider));
});

final lifeRepositoryProvider = Provider<LifeRepository>((ref) {
  return CachedLifeRepository(
    remoteDataSource: ref.watch(lifeRemoteDataSourceProvider),
    localDataSource: ref.watch(lifeLocalDataSourceProvider),
    errorReporter: ref.watch(appErrorReporterProvider),
    contentLocale: ref.contentLocaleReader(),
  );
});

// Life posts come in the App's language: each provider below refreshes in a
// new one (see refreshOnContentLocaleChange).

/// Posts with the member's own read and registration state.
final lifePostListProvider = FutureProvider.autoDispose
    .family<MemberScoped<List<LifePost>>, LifePostListRequest>((ref, request) {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(lifeRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) =>
            repository.getLifePosts(session: session, request: request),
      );
    });

/// The Sunday hero: this week's bulletin with the member's own read state.
final latestLifeBulletinProvider = FutureProvider.autoDispose
    .family<MemberScoped<LifePost?>, LifePostListRequest>((ref, request) {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(lifeRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) =>
            repository.getLatestBulletin(session: session, request: request),
      );
    });

final lifePostByIdProvider = FutureProvider.autoDispose
    .family<LifePost?, String>((ref, postId) async {
      ref.refreshOnContentLocaleChange();
      final repository = ref.watch(lifeRepositoryProvider);
      final session = await ref.watch(currentMemberProvider.future);
      return repository.getLifePostById(postId, session: session);
    });
