import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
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

  /// Throws [MemberSignInRequired] when nobody is signed in.
  Future<GivingStatementExport> fetchExport(int year) {
    return _reportFailure('exporting an annual giving statement', () async {
      final session = await requireCurrentMember(_ref);
      return _ref
          .read(givingRepositoryProvider)
          .fetchStatementExport(session: session, year: year);
    });
  }

  /// Saves the statement PDF and opens it in another app.
  Future<AnnualStatementPdfOpenResult> openPdf(GivingStatementExport export) {
    return _reportFailure(
      'saving an annual giving statement PDF',
      () => _ref.read(annualStatementExportServiceProvider).openPdf(export),
    );
  }

  /// Shares the statement PDF through the system share sheet.
  Future<AnnualStatementPdfShareResult> sharePdf(
    GivingStatementExport export, {
    required String title,
    required String text,
  }) {
    return _reportFailure(
      'sharing an annual giving statement PDF',
      () => _ref
          .read(annualStatementExportServiceProvider)
          .sharePdf(export, title: title, text: text),
    );
  }

  /// Deletes every statement PDF on the device, for sign-out. It never
  /// throws, so sign-out always finishes; an unexpected failure is reported.
  Future<void> deleteDeviceStatementFiles() async {
    try {
      await _reportFailure(
        'deleting annual giving statement PDFs',
        () => _ref.read(annualStatementFileServiceProvider).deleteAllPdfFiles(),
      );
    } catch (_) {
      // Reported; the next export or sign-out deletes them again.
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
