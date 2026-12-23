import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../core/api/api_error.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../data/sermon_progress_models.dart';
import '../../data/sermon_progress_repository.dart';
import '../../domain/sermon.dart';

class SermonPlaybackProgressCoordinator {
  const SermonPlaybackProgressCoordinator({
    required SermonProgressRepository Function() repository,
    required AppErrorReporter errorReporter,
    ValueChanged<String>? onProgressChanged,
  }) : _repository = repository,
       _errorReporter = errorReporter,
       _onProgressChanged = onProgressChanged;

  final SermonProgressRepository Function() _repository;
  final AppErrorReporter _errorReporter;
  final ValueChanged<String>? _onProgressChanged;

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

  Future<void> saveSpeed(double speed) => _repository().saveSpeed(speed);

  Future<Duration> savedPosition(String sermonId) {
    return _repository().savedPosition(sermonId);
  }

  Future<({Duration? restoredPosition, SermonLocalProgress localProgress})>
  restoreLocalPosition({
    required Sermon sermon,
    required Duration? loadedDuration,
    required Future<void> Function(Duration position) seek,
  }) async {
    final repository = _repository();
    final localProgress = await repository.savedLocalProgress(sermon.id);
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

  Future<Duration?> syncRemotePosition({
    required Sermon sermon,
    required Duration? loadedDuration,
    required SermonLocalProgress localProgress,
    required Future<void> Function(Duration position) seek,
    required bool Function() shouldApply,
  }) async {
    final repository = _repository();
    SermonRemoteProgress? remoteProgress;
    try {
      remoteProgress = await repository.fetchRemoteProgress(sermon.id);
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
    if (!isRemoteNewer) {
      return null;
    }

    await repository.applyRemoteProgress(remoteProgress);
    _onProgressChanged?.call(sermon.id);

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
    String? forAccount,
  }) async {
    await _repository().savePosition(
      sermonId: sermonId,
      position: position,
      forAccount: forAccount,
    );
    _onProgressChanged?.call(sermonId);
  }

  Future<void> saveRecentPlayedSermonId(String sermonId) {
    return _repository().saveRecentPlayedSermonId(sermonId);
  }

  Future<void> saveAndReport({
    required Sermon sermon,
    required Duration position,
    required Duration duration,
  }) async {
    if (!sermon.hasAudio) {
      return;
    }
    final completed = isComplete(duration: duration, position: position);
    await _saveLocalProgress(
      sermonId: sermon.id,
      position: position,
      completed: completed,
    );
    await _reportProgress(
      sermonId: sermon.id,
      position: position,
      completed: completed,
    );
  }

  Future<void> saveForSourceSwitch({
    required Sermon sermon,
    required Duration position,
    required Duration duration,
  }) async {
    if (!sermon.hasAudio) {
      return;
    }
    final completed = isComplete(duration: duration, position: position);
    await _saveLocalProgress(
      sermonId: sermon.id,
      position: position,
      completed: completed,
    );
    unawaited(
      _reportProgress(
        sermonId: sermon.id,
        position: position,
        completed: completed,
      ),
    );
  }

  Future<void> _saveLocalProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
  }) async {
    final repository = _repository();
    if (completed) {
      await repository.clearPosition(sermonId);
    } else {
      await repository.savePosition(sermonId: sermonId, position: position);
    }
    _onProgressChanged?.call(sermonId);
  }

  Future<void> _reportProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
  }) async {
    try {
      await _repository().reportProgress(
        sermonId: sermonId,
        position: position,
        completed: completed,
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
