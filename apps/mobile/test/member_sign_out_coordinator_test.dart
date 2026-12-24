import 'dart:async';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/giving/data/annual_statement_file_service.dart';
import 'package:mbc_walkwith/features/member_auth/application/member_sign_out_coordinator.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';

void main() {
  test('revokes the device push token before ending the session', () async {
    final log = <String>[];
    final statements = await _statementDirectoryWithPdf();
    final container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => _RecordingSessionNotifier(log),
        ),
        pushNotificationsControllerProvider.overrideWith(
          () => _RecordingPushController(log),
        ),
        _statementsIn(statements.directory),
      ],
    );

    await container.read(memberSignOutCoordinatorProvider).signOut();

    expect(log, ['revoke:member-token', 'signOut']);
    expect(container.read(memberSessionProvider).value, isNull);
  });

  test('deletes annual statement PDFs left on the device once the session '
      'ended', () async {
    final log = <String>[];
    final statements = await _statementDirectoryWithPdf();
    final container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => _RecordingSessionNotifier(log),
        ),
        pushNotificationsControllerProvider.overrideWith(
          () => _RecordingPushController(log),
        ),
        annualStatementFileServiceProvider.overrideWithValue(
          AnnualStatementFileService(
            temporaryDirectoryProvider: () async {
              log.add('statements');
              return statements.directory;
            },
          ),
        ),
      ],
    );

    await container.read(memberSignOutCoordinatorProvider).signOut();

    expect(log, ['revoke:member-token', 'signOut', 'statements']);
    expect(statements.pdf.existsSync(), isFalse);
    expect(statements.unrelated.existsSync(), isTrue);
  });

  test('a statement cleanup that fails never fails sign-out', () async {
    final log = <String>[];
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionProvider.overrideWith(
          () => _RecordingSessionNotifier(log),
        ),
        pushNotificationsControllerProvider.overrideWith(
          () => _RecordingPushController(log),
        ),
        annualStatementFileServiceProvider.overrideWithValue(
          AnnualStatementFileService(
            temporaryDirectoryProvider: () async =>
                throw const FileSystemException(
                  'temporary directory unavailable',
                  '/private/mbc-giving-statement-giving-statement-2025.pdf',
                ),
          ),
        ),
      ],
    );

    await container.read(memberSignOutCoordinatorProvider).signOut();

    expect(log, ['revoke:member-token', 'signOut']);
    expect(container.read(memberSessionProvider).value, isNull);
    final report = reporter.recentReports.single;
    expect(report.context, 'deleting annual giving statement PDFs');
    // The file name carries the tax year.
    expect(report.description, isNot(contains('2025')));
  });

  test('deletes annual statement PDFs when ending the session fails', () async {
    final statements = await _statementDirectoryWithPdf();
    final container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => _RecordingSessionNotifier(<String>[]),
        ),
        pushNotificationsControllerProvider.overrideWith(
          _FailingPushController.new,
        ),
        annualStatementFileServiceProvider.overrideWithValue(
          AnnualStatementFileService(
            temporaryDirectoryProvider: () async => statements.directory,
          ),
        ),
      ],
    );

    await expectLater(
      container.read(memberSignOutCoordinatorProvider).signOut(),
      throwsStateError,
    );
    expect(statements.pdf.existsSync(), isFalse);
  });

  test('guests skip device revocation', () async {
    final log = <String>[];
    final statements = await _statementDirectoryWithPdf();
    final container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => _RecordingSessionNotifier(log, session: null),
        ),
        pushNotificationsControllerProvider.overrideWith(
          () => _RecordingPushController(log),
        ),
        _statementsIn(statements.directory),
      ],
    );

    await container.read(memberSignOutCoordinatorProvider).signOut();

    expect(log, ['signOut']);
  });
}

class _RecordingSessionNotifier extends MemberSessionNotifier {
  _RecordingSessionNotifier(this._log, {MemberSession? session = _session})
    : _initial = session;

  final List<String> _log;
  final MemberSession? _initial;

  @override
  FutureOr<MemberSession?> build() => _initial;

  @override
  Future<void> signOut() async {
    _log.add('signOut');
    state = const AsyncData(null);
  }
}

class _RecordingPushController extends PushNotificationsController {
  _RecordingPushController(this._log);

  final List<String> _log;

  @override
  PushNotificationsState build() => PushNotificationsState.initial;

  @override
  Future<void> signOutDevice(
    MemberSession session, {
    required Future<void> Function() endSession,
  }) async {
    _log.add('revoke:${session.accessToken}');
    await endSession();
  }
}

class _FailingPushController extends PushNotificationsController {
  @override
  PushNotificationsState build() => PushNotificationsState.initial;

  @override
  Future<void> signOutDevice(
    MemberSession session, {
    required Future<void> Function() endSession,
  }) async {
    throw StateError('sign-out failed');
  }
}

/// Statement PDFs in [directory], never the device's temporary directory.
Override _statementsIn(Directory directory) {
  return annualStatementFileServiceProvider.overrideWithValue(
    AnnualStatementFileService(
      temporaryDirectoryProvider: () async => directory,
    ),
  );
}

/// A temporary directory holding a statement PDF opened in another app and
/// an unrelated file.
Future<({Directory directory, File pdf, File unrelated})>
_statementDirectoryWithPdf() async {
  final directory = await Directory.systemTemp.createTemp(
    'sign_out_statements_test_',
  );
  addTearDown(() => directory.delete(recursive: true));
  final pdf = File(
    '${directory.path}/mbc-giving-statement-giving-statement-2025.pdf',
  )..writeAsBytesSync([37, 80, 68, 70]);
  final unrelated = File('${directory.path}/other.pdf')..writeAsBytesSync([1]);
  return (directory: directory, pdf: pdf, unrelated: unrelated);
}

const _session = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
