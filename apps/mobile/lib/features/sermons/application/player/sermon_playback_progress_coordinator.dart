import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../core/api/api_error.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../data/sermon_progress_models.dart';
import '../../data/sermon_progress_repository.dart';
import '../../domain/sermon.dart';
import 'sermon_device_progress.dart';

/// Reads and writes a sermon's playback progress for the account that started
/// the playback: every read, save and report names that account, so nothing
/// lands with whoever uses the App by the time it runs. Progress on this
/// device goes through [SermonDeviceProgress], which reports its own
/// failures and never throws.
class SermonPlaybackProgressCoordinator {
  SermonPlaybackProgressCoordinator({
    required SermonProgressRepository Function() repository,
    required AppErrorReporter errorReporter,
    ValueChanged<String>? onProgressChanged,
  }) : _repository = repository,
       _errorReporter = errorReporter,
       _onProgressChanged = onProgressChanged,
       _local = SermonDeviceProgress(
         repository: repository,
         errorReporter: errorReporter,
       );

  final SermonProgressRepository Function() _repository;
  final AppErrorReporter _errorReporter;
  final ValueChanged<String>? _onProgressChanged;
  final SermonDeviceProgress _local;

  /// The saved playback speed, or normal speed when it cannot be read.
  double savedSpeed() {
    try {
      return _repository().savedSpeed();
    } catch (error, stack) {
      // Reading a preference does not fail on its own; this is a broken
      // progress repository. Play at normal speed and report it.
      _errorReporter.report(error, stack, context: 'reading the sermon speed');
      return 1;
    }
  }

  Future<void> saveSpeed(double speed) => _local.saveSpeed(speed);

  /// The account using the App now, which a new playback belongs to.
  Future<String> currentAccountKey() => _repository().accountKey();

  Future<({Duration? restoredPosition, SermonLocalProgress localProgress})>
  restoreLocalPosition({
    required Sermon sermon,
    required String accountKey,
    required Duration? loadedDuration,
    required Future<void> Function(Duration position) seek,
  }) async {
    final localProgress = await _local.read(sermon.id, accountKey: accountKey);
    final restoreDuration = loadedDuration ?? sermon.duration;
    if (!SermonProgressThresholds.hasResumableProgress(
      duration: restoreDuration,
      position: localProgress.position,
    )) {
      return (restoredPosition: null, localProgress: localProgress);
    }
    await seek(localProgress.position);
    return (
      restoredPosition: localProgress.position,
      localProgress: localProgress,
    );
  }

  /// Applies [accountKey]'s server progress when it is newer than the local
  /// one. It is kept locally only while [ownsPlayback] says that account still
  /// owns the playback, so a reply that arrives after an account change is
  /// not written at all; [shouldApply] decides whether the player moves to it.
  Future<Duration?> syncRemotePosition({
    required Sermon sermon,
    required String accountKey,
    required Duration? loadedDuration,
    required SermonLocalProgress localProgress,
    required Future<void> Function(Duration position) seek,
    required bool Function() ownsPlayback,
    required bool Function() shouldApply,
  }) async {
    SermonRemoteProgress? remoteProgress;
    try {
      remoteProgress = await _repository().fetchRemoteProgress(
        sermon.id,
        forAccount: accountKey,
      );
    } on ApiError {
      // Playback recovery remains available when progress sync is offline.
      return null;
    } catch (error, stack) {
      // A malformed response or an identity that could not be resolved:
      // keep the local position and report it.
      _errorReporter.report(
        error,
        stack,
        context: 'syncing sermon progress from the server',
      );
      return null;
    }

    if (remoteProgress == null) {
      return null;
    }
    final isRemoteNewer =
        localProgress.updatedAt == null ||
        remoteProgress.updatedAt.isAfter(localProgress.updatedAt!);
    if (!isRemoteNewer || !ownsPlayback()) {
      return null;
    }

    if (await _local.applyRemote(remoteProgress, accountKey: accountKey)) {
      _onProgressChanged?.call(sermon.id);
    }

    if (!shouldApply()) {
      return null;
    }

    final targetPosition = remoteProgress.completed
        ? Duration.zero
        : remoteProgress.position;
    final restoreDuration = loadedDuration ?? sermon.duration;
    if (targetPosition != Duration.zero &&
        !SermonProgressThresholds.hasResumableProgress(
          duration: restoreDuration,
          position: targetPosition,
        )) {
      return null;
    }
    if ((targetPosition - localProgress.position).abs() <
        const Duration(seconds: 2)) {
      return null;
    }
    await seek(targetPosition);
    return targetPosition;
  }

  Future<void> saveLocalPosition({
    required String sermonId,
    required Duration position,
    required String accountKey,
  }) async {
    final saved = await _local.savePosition(
      sermonId: sermonId,
      position: position,
      accountKey: accountKey,
    );
    if (saved) {
      _onProgressChanged?.call(sermonId);
    }
  }

  Future<void> saveRecentPlayedSermonId(
    String sermonId, {
    required String accountKey,
  }) {
    return _local.saveRecentPlayedSermonId(sermonId, accountKey: accountKey);
  }

  Future<void> saveAndReport({
    required Sermon sermon,
    required Duration position,
    required Duration duration,
    required String accountKey,
  }) async {
    if (!sermon.hasAudio) {
      return;
    }
    final completed = isComplete(duration: duration, position: position);
    await _saveLocalProgress(
      sermonId: sermon.id,
      position: position,
      completed: completed,
      accountKey: accountKey,
    );
    await _reportProgress(
      sermonId: sermon.id,
      position: position,
      completed: completed,
      accountKey: accountKey,
    );
  }

  Future<void> saveForSourceSwitch({
    required Sermon sermon,
    required Duration position,
    required Duration duration,
    required String accountKey,
  }) async {
    if (!sermon.hasAudio) {
      return;
    }
    final completed = isComplete(duration: duration, position: position);
    await _saveLocalProgress(
      sermonId: sermon.id,
      position: position,
      completed: completed,
      accountKey: accountKey,
    );
    unawaited(
      _reportProgress(
        sermonId: sermon.id,
        position: position,
        completed: completed,
        accountKey: accountKey,
      ),
    );
  }

  Future<void> _saveLocalProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
    required String accountKey,
  }) async {
    final saved = await _local.savePosition(
      sermonId: sermonId,
      position: position,
      accountKey: accountKey,
      completed: completed,
    );
    if (saved) {
      _onProgressChanged?.call(sermonId);
    }
  }

  Future<void> _reportProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
    required String accountKey,
  }) async {
    try {
      await _repository().reportProgress(
        sermonId: sermonId,
        position: position,
        completed: completed,
        forAccount: accountKey,
      );
    } catch (error, stack) {
      // Local progress is already saved and the next report sends the latest
      // position, so a failed report changes nothing for the member. Only a
      // failure that is not the backend's answer or the network is reported.
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'reporting sermon progress to the server',
      );
    }
  }

  bool isComplete({required Duration duration, required Duration position}) {
    return SermonProgressThresholds.isCompleted(
      duration: duration,
      position: position,
    );
  }
}
