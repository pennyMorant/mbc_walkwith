import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/identity/external_user_identity_repository.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import 'local/sermons_local_data_source.dart';
import 'sermon_progress_models.dart';
import 'sermons_repository.dart';

final sermonProgressRepositoryProvider = Provider<SermonProgressRepository>((
  ref,
) {
  return SermonProgressRepository(
    apiClient: ref.watch(apiClientProvider),
    localDataSource: ref.watch(sermonsLocalDataSourceProvider),
    sharedPreferences: ref.watch(sharedPreferencesProvider),
    useMockRemoteData: ref.watch(appConfigProvider).useMockRemoteData,
    accountKey: () => ref.read(localAccountKeyProvider.future),
    identity: () async {
      final session = await ref.read(memberSessionProvider.future);
      final externalUserId = await ref.read(externalUserIdProvider.future);
      return SermonProgressIdentity(
        externalUserId: externalUserId,
        accessToken: session?.accessToken,
      );
    },
  );
});

final recentPlayedSermonIdProvider =
    NotifierProvider<RecentPlayedSermonIdNotifier, String?>(
      RecentPlayedSermonIdNotifier.new,
    );

final sermonSavedPositionStreamProvider = StreamProvider.autoDispose
    .family<Duration, String>((ref, sermonId) {
      // Re-subscribe in the new account's partition after a sign-in change.
      ref.watch(localAccountKeyProvider);
      return ref
          .watch(sermonProgressRepositoryProvider)
          .watchSavedPosition(sermonId);
    });

final sermonSavedPositionProvider = Provider.autoDispose
    .family<Duration, String>((ref, sermonId) {
      return ref.watch(sermonSavedPositionStreamProvider(sermonId)).value ??
          Duration.zero;
    });

/// The sermon the current account last started playing; it follows the
/// account when the member signs in or out.
class RecentPlayedSermonIdNotifier extends Notifier<String?> {
  @override
  String? build() {
    final accountKey = ref.watch(localAccountKeyProvider).value;
    if (accountKey == null) {
      return null;
    }
    return ref
        .watch(sermonProgressRepositoryProvider)
        .recentPlayedSermonId(accountKey);
  }

  void setCurrent(String sermonId) {
    state = sermonId;
  }
}

class SermonProgressRepository {
  const SermonProgressRepository({
    required this.apiClient,
    required this.localDataSource,
    required this.sharedPreferences,
    required this.useMockRemoteData,
    required this.accountKey,
    required this.identity,
  });

  final ApiClient apiClient;
  final SermonsLocalDataSource localDataSource;
  final SharedPreferences sharedPreferences;
  final bool useMockRemoteData;

  /// Local playback positions are kept per account on this device.
  final Future<String> Function() accountKey;
  final Future<SermonProgressIdentity> Function() identity;

  Future<SermonLocalProgress> savedLocalProgress(String sermonId) async {
    return localDataSource.fetchProgress(
      accountKey: await accountKey(),
      sermonId: sermonId,
    );
  }

  Future<Duration> savedPosition(String sermonId) async {
    return (await savedLocalProgress(sermonId)).position;
  }

  Stream<Duration> watchSavedPosition(String sermonId) async* {
    yield* localDataSource.watchProgress(
      accountKey: await accountKey(),
      sermonId: sermonId,
    );
  }

  Future<double> savedProgress({
    required String sermonId,
    required Duration duration,
  }) async {
    if (duration.inSeconds <= 0) {
      return 0;
    }
    final position = await savedPosition(sermonId);
    if (position <= Duration.zero) {
      return 0;
    }
    if (SermonProgressThresholds.isCompleted(
      duration: duration,
      position: position,
    )) {
      return 0;
    }
    return (position.inMilliseconds / duration.inMilliseconds)
        .clamp(0, 1)
        .toDouble();
  }

  double savedSpeed() {
    final speed = sharedPreferences.getDouble(_speedKey) ?? 1;
    return SermonProgressThresholds.allowedSpeeds.contains(speed) ? speed : 1;
  }

  Future<void> saveSpeed(double speed) async {
    final double nextSpeed =
        SermonProgressThresholds.allowedSpeeds.contains(speed) ? speed : 1;
    await sharedPreferences.setDouble(_speedKey, nextSpeed);
  }

  /// Saves to the current account, or to [forAccount] when playback that
  /// another account started is being put away.
  Future<void> savePosition({
    required String sermonId,
    required Duration position,
    String? forAccount,
  }) async {
    await localDataSource.upsertProgress(
      accountKey: forAccount ?? await accountKey(),
      sermonId: sermonId,
      positionSeconds: position.inSeconds,
      updatedAt: DateTime.now().toUtc(),
    );
  }

  Future<void> clearPosition(String sermonId) async {
    await localDataSource.clearProgressPosition(
      accountKey: await accountKey(),
      sermonId: sermonId,
      updatedAt: DateTime.now().toUtc(),
    );
  }

  Future<void> applyRemoteProgress(SermonRemoteProgress progress) async {
    await localDataSource.upsertProgress(
      accountKey: await accountKey(),
      sermonId: progress.sermonId,
      positionSeconds: progress.completed ? 0 : progress.position.inSeconds,
      updatedAt: progress.updatedAt,
    );
  }

  String? recentPlayedSermonId(String accountKey) {
    final value = sharedPreferences.getString(
      '$_recentPlayedSermonKey:$accountKey',
    );
    if (value == null || value.trim().isEmpty) {
      return null;
    }
    return value;
  }

  Future<void> saveRecentPlayedSermonId(String sermonId) async {
    await sharedPreferences.setString(
      '$_recentPlayedSermonKey:${await accountKey()}',
      sermonId,
    );
  }

  Future<void> reportProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
  }) async {
    if (useMockRemoteData) {
      return;
    }
    final progressIdentity = await identity();
    final encodedSermonId = Uri.encodeComponent(sermonId);
    final response = await apiClient.postJsonMapWithIdentity(
      '/sermons/$encodedSermonId/progress',
      {'positionSeconds': position.inSeconds, 'completed': completed},
      accessToken: progressIdentity.accessToken,
      externalUserId: progressIdentity.externalUserId,
    );
    _progressForSermonFromEnvelope(response, sermonId);
  }

  Future<SermonRemoteProgress?> fetchRemoteProgress(String sermonId) async {
    if (useMockRemoteData) {
      return null;
    }
    final progressIdentity = await identity();
    final encodedSermonId = Uri.encodeComponent(sermonId);
    final response = await apiClient.getJsonMapWithIdentity(
      '/sermons/$encodedSermonId/progress',
      accessToken: progressIdentity.accessToken,
      externalUserId: progressIdentity.externalUserId,
    );
    return _progressForSermonFromEnvelope(response, sermonId);
  }
}

SermonRemoteProgress? _progressFromEnvelope(Map<String, Object?> envelope) {
  final data = envelope['data'];
  if (data == null) {
    return null;
  }
  if (data is! Map<String, Object?>) {
    throw const FormatException('Sermon progress response is malformed.');
  }
  return SermonRemoteProgress.fromJson(data);
}

SermonRemoteProgress? _progressForSermonFromEnvelope(
  Map<String, Object?> envelope,
  String sermonId,
) {
  final progress = _progressFromEnvelope(envelope);
  if (progress != null && progress.sermonId != sermonId) {
    throw const FormatException('Sermon progress resource id does not match.');
  }
  return progress;
}

const _speedKey = 'sermon_playback_speed';
const _recentPlayedSermonKey = 'sermon_recent_played_id';
