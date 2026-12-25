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
/// Sharing deletes its file when the share sheet returns. On Android
/// share_plus shares a copy of its own, which stays because the receiving
/// app may still be reading it; a new PDF and a change of the App's account
/// delete that copy with every other statement PDF.
class AnnualStatementFileService {
  AnnualStatementFileService({
    AnnualStatementDirectoryProvider? temporaryDirectoryProvider,
  }) : _temporaryDirectoryProvider =
           temporaryDirectoryProvider ?? getTemporaryDirectory;

  static const _filenamePrefix = 'mbc-giving-statement-';

  /// Where share_plus copies shared files on Android, under the temporary
  /// directory (`shareCacheFolder` in its `Share.kt`).
  static const _shareCopiesFolder = 'share_plus';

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
    return AnnualStatementPdfFile(path: file.path, filename: filename);
  }

  /// Deletes every statement PDF left on the device, shared copies included.
  Future<void> deleteAllPdfFiles() async {
    await _deleteStatementPdfs(await _temporaryDirectoryProvider());
  }

  Future<void> _deleteStatementPdfs(Directory temporaryDirectory) async {
    final shareCopies = Directory(
      '${temporaryDirectory.path}${Platform.pathSeparator}$_shareCopiesFolder',
    );
    for (final directory in [temporaryDirectory, shareCopies]) {
      if (!directory.existsSync()) {
        continue;
      }
      await for (final entity in directory.list(followLinks: false)) {
        if (entity is File && _isStatementPdf(entity)) {
          await _deleteIfExists(entity);
        }
      }
    }
  }

  /// A file already gone is fine: a share that ends while the account
  /// changes deletes its file too.
  Future<void> _deleteIfExists(File file) async {
    try {
      await file.delete();
    } on PathNotFoundException {
      return;
    }
  }

  Future<void> deletePdfFile(AnnualStatementPdfFile pdfFile) async {
    final file = File(pdfFile.path);
    if (_isStatementPdf(file)) {
      await _deleteIfExists(file);
    }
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
  const AnnualStatementPdfFile({required this.path, required this.filename});

  final String path;
  final String filename;
}
