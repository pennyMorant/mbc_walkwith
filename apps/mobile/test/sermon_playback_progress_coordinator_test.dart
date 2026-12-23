import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_playback_progress_coordinator.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';

import 'sermon_player_test_support.dart';

void main() {
  late RecordingSermonProgressRepository repository;
  late LocalAppErrorReporter reporter;
  late SermonPlaybackProgressCoordinator coordinator;

  setUp(() async {
    final (createdRepository, database) = await createPlayerTestRepository();
    repository = createdRepository;
    addTearDown(() => closeWhenIdle(repository, database));
    reporter = LocalAppErrorReporter(logToConsole: false);
    coordinator = SermonPlaybackProgressCoordinator(
      repository: () => repository,
      errorReporter: reporter,
    );
  });

  Future<void> saveAndReport() {
    return coordinator.saveAndReport(
      sermon: playerTestSermon,
      position: const Duration(minutes: 5),
      duration: playerTestSermon.duration,
      accountKey: 'guest',
    );
  }

  Future<Duration?> syncRemote() {
    return coordinator.syncRemotePosition(
      sermon: playerTestSermon,
      accountKey: 'guest',
      loadedDuration: playerTestSermon.duration,
      localProgress: const SermonLocalProgress(position: Duration.zero),
      seek: (_) async {},
      ownsPlayback: () => true,
      shouldApply: () => true,
    );
  }

  test('a progress report the backend refuses keeps quiet', () async {
    repository.reportError = const ApiError(message: 'offline');

    await saveAndReport();

    expect(
      await repository.savedPosition(playerTestSermon.id),
      const Duration(minutes: 5),
    );
    expect(reporter.recentReports, isEmpty);
  });

  test('a progress report that breaks in the App is reported', () async {
    repository.reportError = const FormatException('bad progress envelope');

    await saveAndReport();

    expect(
      await repository.savedPosition(playerTestSermon.id),
      const Duration(minutes: 5),
    );
    expect(
      reporter.recentReports.single.context,
      'reporting sermon progress to the server',
    );
  });

  test('server progress that is offline keeps quiet', () async {
    repository.fetchError = const ApiError(message: 'offline');

    expect(await syncRemote(), isNull);
    expect(reporter.recentReports, isEmpty);
  });

  test('server progress that cannot be read is reported', () async {
    repository.fetchError = const FormatException('bad progress envelope');

    expect(await syncRemote(), isNull);
    expect(
      reporter.recentReports.single.context,
      'syncing sermon progress from the server',
    );
  });

  test('a broken progress repository plays at normal speed', () {
    final broken = SermonPlaybackProgressCoordinator(
      repository: () => throw StateError('no progress repository'),
      errorReporter: reporter,
    );

    expect(broken.savedSpeed(), 1);
    expect(reporter.recentReports.single.context, 'reading the sermon speed');
  });
}
