import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

import '../domain/giving_record.dart';

typedef AnnualStatementDirectoryProvider = Future<Directory> Function();

final annualStatementFileServiceProvider = Provider<AnnualStatementFileService>(
  (ref) => AnnualStatementFileService(),
);

/// Writes annual statement PDFs to the temporary directory for one export
/// and deletes them again.
///
/// At most one statement PDF stays on the device: a new PDF replaces every
/// earlier one, sharing deletes its file when the share sheet returns, and
/// sign-out deletes them all. A PDF opened in another app stays until then,
/// because that app may still be reading it.
class AnnualStatementFileService {
  AnnualStatementFileService({
    AnnualStatementDirectoryProvider? temporaryDirectoryProvider,
  }) : _temporaryDirectoryProvider =
           temporaryDirectoryProvider ?? getTemporaryDirectory;

  static const _filenamePrefix = 'mbc-giving-statement-';

  final AnnualStatementDirectoryProvider _temporaryDirectoryProvider;

  Future<AnnualStatementPdfFile> writePdf(GivingStatementExport export) async {
    final pdfBase64 = export.pdfBase64;
    if (pdfBase64 == null || pdfBase64.isEmpty) {
      throw StateError('Annual statement PDF is not available.');
    }

    final directory = await _temporaryDirectoryProvider();
    await directory.create(recursive: true);
    await _deleteStatementPdfs(directory);

    final filename = _pdfFilename(export.filename);
    final file = File('${directory.path}${Platform.pathSeparator}$filename');
    await file.writeAsBytes(base64Decode(pdfBase64), flush: true);
    return AnnualStatementPdfFile(
      path: file.path,
      uri: file.uri,
      filename: filename,
    );
  }

  /// Deletes every statement PDF this App left in the temporary directory.
  Future<void> deleteAllPdfFiles() async {
    await _deleteStatementPdfs(await _temporaryDirectoryProvider());
  }

  Future<void> _deleteStatementPdfs(Directory directory) async {
    if (!directory.existsSync()) {
      return;
    }
    await for (final entity in directory.list(followLinks: false)) {
      if (entity is File && _isStatementPdf(entity)) {
        await entity.delete();
      }
    }
  }

  Future<void> deletePdfFile(AnnualStatementPdfFile pdfFile) async {
    final file = File(pdfFile.path);
    if (!file.existsSync() || !_isStatementPdf(file)) {
      return;
    }
    await file.delete();
  }

  bool _isStatementPdf(File file) {
    final filename = file.uri.pathSegments.isEmpty
        ? file.path
        : file.uri.pathSegments.last;
    return filename.startsWith(_filenamePrefix) &&
        filename.toLowerCase().endsWith('.pdf');
  }

  String _pdfFilename(String sourceFilename) {
    final withoutCsv = sourceFilename.replaceFirst(
      RegExp(r'\.csv$', caseSensitive: false),
      '',
    );
    final trimmed = withoutCsv.trim().isEmpty ? 'statement' : withoutCsv.trim();
    final normalized = trimmed
        .replaceAll(RegExp(r'[^A-Za-z0-9._-]+'), '_')
        .replaceAll(RegExp(r'_+'), '_')
        .replaceAll(RegExp(r'^_+|_+$'), '');
    final basename = normalized.startsWith(_filenamePrefix)
        ? normalized.substring(_filenamePrefix.length)
        : normalized;
    final safeBasename = basename.isEmpty ? 'statement' : basename;
    return '$_filenamePrefix$safeBasename.pdf';
  }
}

class AnnualStatementPdfFile {
  const AnnualStatementPdfFile({
    required this.path,
    required this.uri,
    required this.filename,
  });

  final String path;
  final Uri uri;
  final String filename;
}
