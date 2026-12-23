import 'package:drift/drift.dart';

import '../../../../core/database/app_database.dart';
import '../sermon_progress_models.dart';

/// Per-account sermon playback positions in `local_sermon_progress`.
class SermonLocalProgressStore {
  const SermonLocalProgressStore({required this.database});

  final AppDatabase database;

  Future<SermonLocalProgress> fetch({
    required String accountKey,
    required String sermonId,
  }) async {
    final row = await _progressQuery(accountKey, sermonId).getSingleOrNull();
    if (row == null) {
      return const SermonLocalProgress(position: Duration.zero);
    }
    return SermonLocalProgress(
      position: Duration(seconds: row.positionSeconds),
      updatedAt: row.updatedAt.toUtc(),
    );
  }

  Stream<Duration> watch({
    required String accountKey,
    required String sermonId,
  }) {
    return _progressQuery(accountKey, sermonId)
        .watchSingleOrNull()
        .map(
          (row) => row == null
              ? Duration.zero
              : Duration(seconds: row.positionSeconds),
        )
        .distinct();
  }

  Future<void> upsert({
    required String accountKey,
    required String sermonId,
    required int positionSeconds,
    required DateTime updatedAt,
  }) async {
    await database
        .into(database.localSermonProgress)
        .insertOnConflictUpdate(
          LocalSermonProgressCompanion.insert(
            accountKey: accountKey,
            sermonId: sermonId,
            positionSeconds: positionSeconds < 0 ? 0 : positionSeconds,
            updatedAt: updatedAt.toUtc(),
          ),
        );
  }

  Future<void> clearPosition({
    required String accountKey,
    required String sermonId,
    required DateTime updatedAt,
  }) async {
    await upsert(
      accountKey: accountKey,
      sermonId: sermonId,
      positionSeconds: 0,
      updatedAt: updatedAt,
    );
  }

  SingleOrNullSelectable<LocalSermonProgressEntry> _progressQuery(
    String accountKey,
    String sermonId,
  ) {
    return database.select(database.localSermonProgress)
      ..where((progress) => progress.accountKey.equals(accountKey))
      ..where((progress) => progress.sermonId.equals(sermonId))
      ..limit(1);
  }
}
