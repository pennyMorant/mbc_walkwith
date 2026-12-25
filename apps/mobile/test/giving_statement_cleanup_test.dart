import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/giving/application/giving_statement_actions.dart';
import 'package:mbc_walkwith/features/giving/application/giving_statement_cleanup.dart';
import 'package:mbc_walkwith/features/giving/data/annual_statement_export_service.dart';
import 'package:mbc_walkwith/features/giving/data/annual_statement_file_service.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/annual_statement_export_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

import 'member_switch_test_support.dart';

/// Annual statement PDFs belong to the member who exported them.
void main() {
  late _Device device;

  setUp(() async => device = await _Device.start());
  tearDown(() => device.close());

  test('a member keeps their PDFs until the App stops being theirs', () async {
    device.session = memberSwitchA;
    final container = device.container();
    await _settle(container);
    // The same member with a new token or profile is no account change.
    container.invalidate(memberSessionProvider);
    await _settle(container);
    expect(device.pdfs, everyElement(isTrue));

    // However it ended: a rejected token and a password reset sign out here
    // without the sign-out button.
    device.session = null;
    container.invalidate(memberSessionProvider);
    await _settle(container);
    expect(device.pdfs, everyElement(isFalse));
  });

  test('another member signing in deletes them', () async {
    device.session = memberSwitchA;
    final container = device.container();
    await _settle(container);

    device.session = memberSwitchB;
    container.invalidate(memberSessionProvider);
    await _settle(container);

    expect(device.pdfs, everyElement(isFalse));
  });

  test(
    'an App that starts as a guest deletes what an earlier run left',
    () async {
      await _settle(device.container());

      expect(device.pdfs, everyElement(isFalse));
    },
  );

  test('a cleanup that fails is reported without the file path', () async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionProvider.overrideWith(() => _Session(() => null)),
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
    )..listen(givingStatementCleanupProvider, (_, _) {});
    await _settle(container);

    final report = reporter.recentReports.single;
    expect(report.context, 'deleting annual giving statement PDFs');
    // The file name carries the tax year.
    expect(report.description, isNot(contains('2025')));
  });

  test(
    'a share that writes its PDF after the account changed deletes it',
    () async {
      device.session = memberSwitchA;
      final sharing = Completer<void>();
      final container = device.container(
        exportService: _LateExportService(device, sharing.future),
      );
      await _settle(container);
      final share = container
          .read(givingStatementActionsProvider)
          .sharePdf(_export, title: 'Statement', text: 'Statement');

      device.session = null;
      container.invalidate(memberSessionProvider);
      await _settle(container);
      sharing.complete();
      await share;

      expect(device.pdfs, everyElement(isFalse));
    },
  );

  test(
    'an export that arrives for another member is not handed over',
    () async {
      device.session = memberSwitchA;
      final repository = _GivingRepository();
      final container = device.container(repository: repository);
      await _settle(container);
      final export = container
          .read(givingStatementActionsProvider)
          .fetchExport(2025);
      final refused = expectLater(export, throwsA(isA<MemberSignInRequired>()));
      await _settle(container);

      device.session = memberSwitchB;
      container.invalidate(memberSessionProvider);
      await _settle(container);
      repository.answer.complete(_export);

      await refused;
    },
  );

  testWidgets('the export sheet closes when the member signs out', (
    tester,
  ) async {
    var session = memberSwitchA as MemberSession?;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          memberSessionProvider.overrideWith(() => _Session(() => session)),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  builder: (_) =>
                      const AnnualStatementExportSheet(export: _export),
                ),
                child: const Text('Open'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    expect(find.text('Share PDF'), findsOneWidget);
    expect(find.text('synthetic csv'), findsOneWidget);

    session = null;
    ProviderScope.containerOf(tester.element(find.text('Open')))
        .invalidate(memberSessionProvider);
    await tester.pumpAndSettle();

    expect(find.text('synthetic csv'), findsNothing);
    expect(find.text('Open'), findsOneWidget);
  });
}

Future<void> _settle(ProviderContainer container) async {
  await container.read(localAccountKeyProvider.future);
  // The deletion is real file I/O that nothing awaits.
  await Future<void>.delayed(const Duration(milliseconds: 50));
}

class _Session extends MemberSessionNotifier {
  _Session(this._read);

  final MemberSession? Function() _read;

  @override
  Future<MemberSession?> build() async => _read();
}

/// A device holding a statement PDF and the copy share_plus made of it.
class _Device {
  _Device._(this._temporary);

  static Future<_Device> start() async {
    final device = _Device._(
      await Directory.systemTemp.createTemp('giving_statement_cleanup_test_'),
    );
    Directory('${device._temporary.path}/share_plus').createSync();
    device.writePdfs();
    return device;
  }

  final Directory _temporary;
  MemberSession? session;

  List<File> get _files => [
    File('${_temporary.path}/mbc-giving-statement-2025.pdf'),
    File('${_temporary.path}/share_plus/mbc-giving-statement-2025.pdf'),
  ];

  List<bool> get pdfs => [for (final file in _files) file.existsSync()];

  void writePdfs() {
    for (final file in _files) {
      file.writeAsBytesSync([37, 80, 68, 70]);
    }
  }

  ProviderContainer container({
    AnnualStatementExportService? exportService,
    GivingRepository? repository,
  }) {
    return ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(() => _Session(() => session)),
        annualStatementFileServiceProvider.overrideWithValue(
          AnnualStatementFileService(
            temporaryDirectoryProvider: () async => _temporary,
          ),
        ),
        if (exportService != null)
          annualStatementExportServiceProvider.overrideWithValue(exportService),
        if (repository != null)
          givingRepositoryProvider.overrideWithValue(repository),
      ],
    )..listen(givingStatementCleanupProvider, (_, _) {});
  }

  Future<void> close() => _temporary.delete(recursive: true);
}

class _LateExportService extends Fake implements AnnualStatementExportService {
  _LateExportService(this._device, this._ready);

  final _Device _device;
  final Future<void> _ready;

  @override
  Future<AnnualStatementPdfShareResult> sharePdf(
    GivingStatementExport export, {
    required String title,
    required String text,
  }) async {
    await _ready;
    _device.writePdfs();
    return const AnnualStatementPdfShareResult(completed: true);
  }
}

class _GivingRepository extends Fake implements GivingRepository {
  final answer = Completer<GivingStatementExport>();

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) => answer.future;
}

const _export = GivingStatementExport(
  filename: 'giving-statement-2025.csv',
  contentType: 'text/csv',
  csv: 'synthetic csv',
  pdfBase64: 'JVBERi0=',
);
