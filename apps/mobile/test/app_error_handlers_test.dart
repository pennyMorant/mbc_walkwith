import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_handlers.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late FlutterExceptionHandler? originalFlutterHandler;
  late ErrorCallback? originalPlatformHandler;

  setUp(() {
    originalFlutterHandler = FlutterError.onError;
    originalPlatformHandler = PlatformDispatcher.instance.onError;
  });

  tearDown(() {
    FlutterError.onError = originalFlutterHandler;
    PlatformDispatcher.instance.onError = originalPlatformHandler;
  });

  test(
    'framework errors are reported and still reach the previous handler',
    () {
      final reporter = _RecordingReporter();
      final previous = <FlutterErrorDetails>[];
      FlutterError.onError = previous.add;

      installAppErrorHandlers(reporter);
      final error = StateError('layout failed');
      FlutterError.reportError(
        FlutterErrorDetails(
          exception: error,
          stack: StackTrace.current,
          library: 'rendering library',
          context: ErrorDescription('during performLayout()'),
        ),
      );

      expect(previous.single.exception, same(error));
      final report = reporter.reports.single;
      expect(report.error, same(error));
      expect(report.context, 'during performLayout() (rendering library)');
      expect(report.fatal, isTrue);
    },
  );

  test('silent framework errors are reported as non-fatal', () {
    final reporter = _RecordingReporter();
    FlutterError.onError = (_) {};

    installAppErrorHandlers(reporter);
    FlutterError.reportError(
      FlutterErrorDetails(exception: StateError('image failed'), silent: true),
    );

    expect(reporter.reports.single.fatal, isFalse);
  });

  test('uncaught async errors are reported as fatal', () {
    final reporter = _RecordingReporter();
    PlatformDispatcher.instance.onError = null;

    installAppErrorHandlers(reporter);
    final error = StateError('async failure');
    final handled = PlatformDispatcher.instance.onError!(
      error,
      StackTrace.current,
    );

    // The engine keeps logging the error when no earlier handler took it.
    expect(handled, isFalse);
    expect(reporter.reports.single.error, same(error));
    expect(reporter.reports.single.fatal, isTrue);
    expect(reporter.reports.single.context, 'uncaught async error');
  });

  test(
    'an earlier platform handler still decides whether it handled the error',
    () {
      final reporter = _RecordingReporter();
      final seen = <Object>[];
      PlatformDispatcher.instance.onError = (error, stack) {
        seen.add(error);
        return true;
      };

      installAppErrorHandlers(reporter);
      final error = StateError('async failure');

      expect(
        PlatformDispatcher.instance.onError!(error, StackTrace.empty),
        isTrue,
      );
      expect(seen.single, same(error));
      expect(reporter.reports, hasLength(1));
    },
  );

  test('the returned callback restores the previous handlers', () {
    void flutterHandler(FlutterErrorDetails details) {}
    bool platformHandler(Object error, StackTrace stack) => true;
    FlutterError.onError = flutterHandler;
    PlatformDispatcher.instance.onError = platformHandler;

    final restore = installAppErrorHandlers(_RecordingReporter());
    expect(FlutterError.onError, isNot(same(flutterHandler)));

    restore();
    expect(FlutterError.onError, same(flutterHandler));
    expect(PlatformDispatcher.instance.onError, same(platformHandler));
  });
}

class _RecordingReporter implements AppErrorReporter {
  final reports = <({Object error, String? context, bool fatal})>[];

  @override
  void report(
    Object error,
    StackTrace stack, {
    String? context,
    bool fatal = false,
  }) {
    reports.add((error: error, context: context, fatal: fatal));
  }
}
