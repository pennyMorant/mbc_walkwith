import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/database/app_database.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/localization/app_content_locale.dart';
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
