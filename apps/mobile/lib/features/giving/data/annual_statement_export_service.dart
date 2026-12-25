import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../domain/giving_record.dart';
import 'annual_statement_file_service.dart';

final annualStatementExportServiceProvider =
    Provider<AnnualStatementExportService>((ref) {
      return AnnualStatementExportService(
        fileService: ref.watch(annualStatementFileServiceProvider),
      );
    });

class AnnualStatementExportService {
  AnnualStatementExportService({
    required AnnualStatementFileService fileService,
    SharePlus? share,
  }) : _fileService = fileService,
       _share = share ?? SharePlus.instance;

  final AnnualStatementFileService _fileService;
  final SharePlus _share;

  Future<AnnualStatementPdfShareResult> sharePdf(
    GivingStatementExport export, {
    required String title,
    required String text,
  }) async {
    final file = await _fileService.writePdf(export);
    try {
      final result = await _share.share(
        ShareParams(
          title: title,
          text: text,
          files: [
            XFile(file.path, mimeType: 'application/pdf', name: file.filename),
          ],
        ),
      );
      return AnnualStatementPdfShareResult(
        completed: result.status != ShareResultStatus.dismissed,
      );
    } finally {
      await _fileService.deletePdfFile(file);
    }
  }
}

class AnnualStatementPdfShareResult {
  const AnnualStatementPdfShareResult({required this.completed});

  final bool completed;
}
