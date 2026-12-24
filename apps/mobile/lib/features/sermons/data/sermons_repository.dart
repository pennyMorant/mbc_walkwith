import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/database/app_database.dart';
import '../../../core/localization/app_content_locale.dart';
import 'cached_sermons_repository.dart';
import 'local/sermons_local_data_source.dart';
import 'remote/api_sermons_remote_data_source.dart';
import 'remote/mock_sermons_remote_data_source.dart';
import 'remote/sermons_remote_data_source.dart';
import 'sermons_repository_contract.dart';

export 'cached_sermons_repository.dart';
export 'remote_sermons_repository.dart';
export 'sermons_repository_contract.dart';

final sermonsRemoteDataSourceProvider = Provider<SermonsRemoteDataSource>((
  ref,
) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return MockSermonsRemoteDataSource();
  }
  return ApiSermonsRemoteDataSource(apiClient: ref.watch(apiClientProvider));
});

final sermonsLocalDataSourceProvider = Provider<SermonsLocalDataSource>((ref) {
  return SermonsLocalDataSource(database: ref.watch(appDatabaseProvider));
});

final sermonsRepositoryProvider = Provider<SermonsRepository>((ref) {
  return CachedSermonsRepository(
    remoteDataSource: ref.watch(sermonsRemoteDataSourceProvider),
    localDataSource: ref.watch(sermonsLocalDataSourceProvider),
    contentLocale: ref.contentLocaleReader(),
  );
});
