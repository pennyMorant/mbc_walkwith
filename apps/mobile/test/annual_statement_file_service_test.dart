import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/giving/data/annual_statement_file_service.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';

void main() {
  test(
    'writes annual statement PDFs into a temporary statement file',
    () async {
      final tempDirectory = await Directory.systemTemp.createTemp(
        'annual_statement_file_service_test_',
      );
      addTearDown(() => tempDirectory.delete(recursive: true));
      final service = AnnualStatementFileService(
        temporaryDirectoryProvider: () async => tempDirectory,
      );
      final export = GivingStatementExport(
        filename: 'giving statement 2025.csv',
        contentType: 'text/csv',
        csv: 'statementId,mock',
        pdfBase64: base64Encode([37, 80, 68, 70]),
      );

      final file = await service.writePdf(export);

      expect(file.filename, 'mbc-giving-statement-giving_statement_2025.pdf');
      expect(file.path, contains(tempDirectory.path));
      expect(await File(file.path).readAsBytes(), [37, 80, 68, 70]);
    },
  );

  test('a new statement PDF replaces every earlier one', () async {
    final tempDirectory = await Directory.systemTemp.createTemp(
      'annual_statement_replace_test_',
    );
    addTearDown(() => tempDirectory.delete(recursive: true));
    final service = AnnualStatementFileService(
      temporaryDirectoryProvider: () async => tempDirectory,
    );
    final earlier = File(
      '${tempDirectory.path}/mbc-giving-statement-giving-statement-2024.pdf',
    )..writeAsBytesSync([1]);
    final unrelated = File('${tempDirectory.path}/other.pdf')
      ..writeAsBytesSync([3]);

    final file = await service.writePdf(_export2025);

    expect(earlier.existsSync(), isFalse);
    expect(File(file.path).existsSync(), isTrue);
    expect(unrelated.existsSync(), isTrue);
  });

  test('deleting every statement PDF without a temporary directory does '
      'nothing', () async {
    final parent = await Directory.systemTemp.createTemp(
      'annual_statement_missing_test_',
    );
    addTearDown(() => parent.delete(recursive: true));
    final missing = Directory('${parent.path}/missing');
    final service = AnnualStatementFileService(
      temporaryDirectoryProvider: () async => missing,
    );

    await service.deleteAllPdfFiles();

    expect(missing.existsSync(), isFalse);
  });

  test('deletes every statement PDF and nothing else', () async {
    final tempDirectory = await Directory.systemTemp.createTemp(
      'annual_statement_cleanup_test_',
    );
    addTearDown(() => tempDirectory.delete(recursive: true));
    final service = AnnualStatementFileService(
      temporaryDirectoryProvider: () async => tempDirectory,
    );
    final written = await service.writePdf(_export2025);
    final unrelated = File('${tempDirectory.path}/other.pdf')
      ..writeAsBytesSync([3]);

    // share_plus shares its own copy on Android.
    final shareCopies = Directory('${tempDirectory.path}/share_plus')
      ..createSync();
    final sharedCopy = File('${shareCopies.path}/${written.filename}')
      ..writeAsBytesSync([37, 80, 68, 70]);
    final otherShare = File('${shareCopies.path}/other.pdf')
      ..writeAsBytesSync([3]);

    await service.deleteAllPdfFiles();

    expect(File(written.path).existsSync(), isFalse);
    expect(sharedCopy.existsSync(), isFalse);
    expect(unrelated.existsSync(), isTrue);
    expect(otherShare.existsSync(), isTrue);
  });

  test(
    'deletes a generated statement PDF without touching unrelated files',
    () async {
      final tempDirectory = await Directory.systemTemp.createTemp(
        'annual_statement_delete_test_',
      );
      addTearDown(() => tempDirectory.delete(recursive: true));
      final service = AnnualStatementFileService(
        temporaryDirectoryProvider: () async => tempDirectory,
      );
      final export = GivingStatementExport(
        filename: 'giving-statement-2025.csv',
        contentType: 'text/csv',
        csv: 'statementId,mock',
        pdfBase64: base64Encode([37, 80, 68, 70]),
      );
      final unrelated = File('${tempDirectory.path}/other.pdf')
        ..writeAsBytesSync([7]);

      final file = await service.writePdf(export);
      await service.deletePdfFile(file);

      expect(File(file.path).existsSync(), isFalse);
      expect(unrelated.existsSync(), isTrue);
    },
  );
}

final _export2025 = GivingStatementExport(
  filename: 'giving-statement-2025.csv',
  contentType: 'text/csv',
  csv: 'statementId,mock',
  pdfBase64: base64Encode([37, 80, 68, 70]),
);
