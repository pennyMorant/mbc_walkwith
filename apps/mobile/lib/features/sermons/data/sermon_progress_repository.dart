import '../../../core/identity/member_scoped_value.dart';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/identity/current_identity.dart';
import '../../../core/identity/local_account_key.dart';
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
      final identity = await ref.read(currentIdentityProvider.future);
      return SermonProgressIdentity(
        accountKey: identity.accountKey,
        externalUserId: identity.externalUserId,
        accessToken: identity.accessToken,
      );
    },
  );
});

/// The saved position in the account's own partition, tagged with that
/// account; it subscribes again after a sign-in change.
final sermonSavedPositionStreamProvider = StreamProvider.autoDispose
    .family<MemberScoped<Duration>, String>((ref, sermonId) async* {
      final repository = ref.watch(sermonProgressRepositoryProvider);
      final accountKey = await ref.watch(localAccountKeyProvider.future);
      yield* repository
          .watchSavedPosition(sermonId)
          .map((position) => MemberScoped(accountKey, position));
    });

final sermonSavedPositionProvider = Provider.autoDispose
    .family<Duration, String>((ref, sermonId) {
      return ref
              .watch(sermonSavedPositionStreamProvider(sermonId))
              .memberValueFor(ref.watch(localAccountKeyProvider)) ??
          Duration.zero;
    });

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

  /// Reads the current account's progress, or [forAccount]'s.
  Future<SermonLocalProgress> savedLocalProgress(
    String sermonId, {
    String? forAccount,
  }) async {
    return localDataSource.fetchProgress(
      accountKey: forAccount ?? await accountKey(),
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

  /// Saves to the current account, or to [forAccount]: the player saves to
  /// the account that started the playback.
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

  Future<void> clearPosition(String sermonId, {String? forAccount}) async {
    await localDataSource.clearProgressPosition(
      accountKey: forAccount ?? await accountKey(),
      sermonId: sermonId,
      updatedAt: DateTime.now().toUtc(),
    );
  }

  /// Keeps server progress fetched for [forAccount] in that account's
  /// partition, whoever uses the App when the reply arrives.
  Future<void> applyRemoteProgress(
    SermonRemoteProgress progress, {
    required String forAccount,
  }) async {
    await localDataSource.upsertProgress(
      accountKey: forAccount,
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

  Future<void> saveRecentPlayedSermonId(
    String sermonId, {
    String? forAccount,
  }) async {
    await sharedPreferences.setString(
      '$_recentPlayedSermonKey:${forAccount ?? await accountKey()}',
      sermonId,
    );
  }

  /// Reports [forAccount]'s position. Nothing is sent once another account
  /// uses the App: its credentials must not carry this progress, and the
  /// earlier account's token may already be revoked.
  Future<void> reportProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
    required String forAccount,
  }) async {
    if (useMockRemoteData) {
      return;
    }
    final progressIdentity = await identity();
    if (progressIdentity.accountKey != forAccount) {
      return;
    }
    final encodedSermonId = Uri.encodeComponent(sermonId);
    final response = await apiClient.postJsonMapWithIdentity(
      '/sermons/$encodedSermonId/progress',
      {'positionSeconds': position.inSeconds, 'completed': completed},
      accessToken: progressIdentity.accessToken,
      externalUserId: progressIdentity.externalUserId,
    );
    _progressForSermonFromEnvelope(response, sermonId);
  }

  /// [forAccount]'s server progress, or null when there is none or another
  /// account uses the App by the time the request would be sent.
  Future<SermonRemoteProgress?> fetchRemoteProgress(
    String sermonId, {
    required String forAccount,
  }) async {
    if (useMockRemoteData) {
      return null;
    }
    final progressIdentity = await identity();
    if (progressIdentity.accountKey != forAccount) {
      return null;
    }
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
