import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/database/app_database.dart';
import '../../../core/identity/current_member.dart';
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
export 'remote_life_repository.dart';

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
  );
});

final lifePostListProvider =
    FutureProvider.family<List<LifePost>, LifePostListRequest>((
      ref,
      request,
    ) async {
      final session = await ref.watch(currentMemberProvider.future);
      return ref
          .watch(lifeRepositoryProvider)
          .getLifePosts(session: session, request: request);
    });

final lifePostsProvider = FutureProvider<List<LifePost>>((ref) async {
  final session = await ref.watch(currentMemberProvider.future);
  return ref.watch(lifeRepositoryProvider).getLifePosts(session: session);
});

final latestLifeBulletinProvider =
    FutureProvider.family<LifePost?, LifePostListRequest>((ref, request) async {
      final session = await ref.watch(currentMemberProvider.future);
      return ref
          .watch(lifeRepositoryProvider)
          .getLatestBulletin(session: session, request: request);
    });

final lifePostByIdProvider = FutureProvider.family<LifePost?, String>((
  ref,
  postId,
) async {
  final session = await ref.watch(currentMemberProvider.future);
  return ref
      .watch(lifeRepositoryProvider)
      .getLifePostById(postId, session: session);
});
