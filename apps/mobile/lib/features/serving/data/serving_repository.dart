import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import 'api_serving_repository.dart';
import 'mock_serving_repository.dart';
import 'serving_repository_contract.dart';

export 'serving_repository_contract.dart';
export 'api_serving_repository.dart';
export 'mock_serving_repository.dart';

final servingRepositoryProvider = Provider<ServingRepository>((ref) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return MockServingRepository();
  }
  return ApiServingRepository(apiClient: ref.watch(apiClientProvider));
});
