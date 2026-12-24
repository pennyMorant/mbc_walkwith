import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/content_packs/content_pack_providers.dart';
import '../../../core/database/app_database.dart';
import 'local_study_repository.dart';
import 'study_repository_contract.dart';

final studyRepositoryProvider = Provider<StudyRepository>((ref) {
  return LocalStudyRepository(
    database: ref.watch(appDatabaseProvider),
    contentPackManager: ref.watch(contentPackManagerProvider),
  );
});
