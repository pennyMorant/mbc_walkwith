import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/study/data/bible_book_intro_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('reads the bundled introduction in the reader language', () async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final repository = BibleBookIntroRepository(errorReporter: reporter);

    expect(await repository.loadIntro('rom', const Locale('en')), isNotEmpty);
    expect(reporter.recentReports, isEmpty);
  });

  test('a bundle that fails to load is reported and tried again', () async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final bundle = _MissingAssetBundle();
    final repository = BibleBookIntroRepository(
      errorReporter: reporter,
      assetBundle: bundle,
    );

    expect(await repository.loadIntro('rom', const Locale('en')), isNull);
    expect(await repository.loadIntro('gen', const Locale('en')), isNull);

    expect(bundle.loads, 2);
    expect(reporter.recentReports.map((report) => report.context), [
      'loading the bundled Bible book introductions',
      'loading the bundled Bible book introductions',
    ]);
  });
}

class _MissingAssetBundle extends CachingAssetBundle {
  int loads = 0;

  @override
  Future<String> loadString(String key, {bool cache = true}) async {
    loads++;
    throw FlutterError('Unable to load asset: "$key".');
  }

  @override
  Future<ByteData> load(String key) {
    throw UnimplementedError('Only strings are read in these tests.');
  }
}
