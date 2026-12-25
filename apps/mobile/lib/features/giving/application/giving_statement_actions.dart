import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../data/annual_statement_export_service.dart';
import '../data/annual_statement_file_service.dart';
import '../data/giving_repository.dart';
import '../domain/giving_record.dart';

final givingStatementActionsProvider = Provider<GivingStatementActions>(
  (ref) => GivingStatementActions(ref),
);

/// Annual giving statement exports for the signed-in member. The export is
/// shown only in the sheet that asked for it and is never cached.
///
/// Each action reports an unexpected failure, naming only the step, and
/// rethrows it for the screen to show.
class GivingStatementActions {
  const GivingStatementActions(this._ref);

  final Ref _ref;

  /// Throws [MemberSignInRequired] when nobody is signed in, or the member
  /// who asked no longer is by the time the export arrives.
  Future<GivingStatementExport> fetchExport(int year) {
    return _reportFailure('exporting an annual giving statement', () async {
      final session = await requireCurrentMember(_ref);
      final export = await _ref
          .read(givingRepositoryProvider)
          .fetchStatementExport(session: session, year: year);
      final current = await requireCurrentMember(_ref);
      if (current.member.id != session.member.id) {
        throw const MemberSignInRequired();
      }
      return export;
    });
  }

  /// Shares the statement PDF through the system share sheet, which can also
  /// save it. The account may change meanwhile, after its files were deleted
  /// but before this one was written, so then they are deleted again.
  Future<AnnualStatementPdfShareResult> sharePdf(
    GivingStatementExport export, {
    required String title,
    required String text,
  }) async {
    final account = settledAccountKey(_ref.read(localAccountKeyProvider));
    try {
      return await _reportFailure(
        'sharing an annual giving statement PDF',
        () => _ref
            .read(annualStatementExportServiceProvider)
            .sharePdf(export, title: title, text: text),
      );
    } finally {
      if (settledAccountKey(_ref.read(localAccountKeyProvider)) != account) {
        await deleteDeviceStatementFiles();
      }
    }
  }

  /// Deletes every statement PDF on the device, once the account changed
  /// (`givingStatementCleanupProvider`). It never throws; an unexpected
  /// failure is reported.
  Future<void> deleteDeviceStatementFiles() async {
    try {
      await _reportFailure(
        'deleting annual giving statement PDFs',
        () => _ref.read(annualStatementFileServiceProvider).deleteAllPdfFiles(),
      );
    } catch (_) {
      // Reported; the next export or account change deletes them again.
    }
  }

  Future<T> _reportFailure<T>(
    String context,
    Future<T> Function() action,
  ) async {
    final errorReporter = _ref.read(appErrorReporterProvider);
    try {
      return await action();
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        _withoutFilePath(error),
        stack,
        context: context,
      );
      rethrow;
    }
  }
}

/// A file error names the statement file, whose name carries the tax year.
Object _withoutFilePath(Object error) {
  if (error is FileSystemException) {
    return FileSystemException(error.message, null, error.osError);
  }
  return error;
}
