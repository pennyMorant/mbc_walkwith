import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../data/sermon_progress_models.dart';
import '../../data/sermon_progress_repository.dart';

/// Sermon progress kept on this device for one account: positions, the
/// recently played sermon and the playback speed.
///
/// Local storage does not fail on its own, so a failed read or save is
/// reported here and playback goes on: a position that cannot be read plays
/// from the start, and the next save writes the latest one again. Saves run
/// unawaited from engine events and timers, so none of these methods throws.
class SermonDeviceProgress {
  const SermonDeviceProgress({
    required SermonProgressRepository Function() repository,
    required AppErrorReporter errorReporter,
  }) : _repository = repository,
       _errorReporter = errorReporter;

  final SermonProgressRepository Function() _repository;
  final AppErrorReporter _errorReporter;

  /// The position saved for [accountKey], or the start when it cannot be
  /// read.
  Future<SermonLocalProgress> read(
    String sermonId, {
    required String accountKey,
  }) async {
    try {
      return await _repository().savedLocalProgress(
        sermonId,
        forAccount: accountKey,
      );
    } catch (error, stack) {
      _errorReporter.report(
        error,
        stack,
        context: 'reading sermon progress saved locally',
      );
      return const SermonLocalProgress(position: Duration.zero);
    }
  }

  /// Saves [position], or clears it once the sermon is [completed]. Returns
  /// whether it was saved.
  Future<bool> savePosition({
    required String sermonId,
    required Duration position,
    required String accountKey,
    bool completed = false,
  }) {
    return _save(() {
      final repository = _repository();
      return completed
          ? repository.clearPosition(sermonId, forAccount: accountKey)
          : repository.savePosition(
              sermonId: sermonId,
              position: position,
              forAccount: accountKey,
            );
    });
  }

  /// Keeps server progress that is newer than this device's. Returns whether
  /// it was saved.
  Future<bool> applyRemote(
    SermonRemoteProgress progress, {
    required String accountKey,
  }) {
    return _save(
      () => _repository().applyRemoteProgress(progress, forAccount: accountKey),
      context: 'saving server sermon progress locally',
    );
  }

  Future<void> saveRecentPlayedSermonId(
    String sermonId, {
    required String accountKey,
  }) async {
    await _save(
      () => _repository().saveRecentPlayedSermonId(
        sermonId,
        forAccount: accountKey,
      ),
      context: 'saving the recently played sermon',
    );
  }

  Future<void> saveSpeed(double speed) async {
    await _save(
      () => _repository().saveSpeed(speed),
      context: 'saving the sermon speed',
    );
  }

  Future<bool> _save(
    Future<void> Function() write, {
    String context = 'saving sermon progress locally',
  }) async {
    try {
      await write();
      return true;
    } catch (error, stack) {
      _errorReporter.report(error, stack, context: context);
      return false;
    }
  }
}
