import 'package:flutter/foundation.dart';

import 'app_error_reporter.dart';

/// Sends uncaught framework errors (`FlutterError.onError`) and uncaught
/// asynchronous errors (`PlatformDispatcher.onError`) to [reporter].
///
/// The handlers that were installed before still run, and the engine still
/// logs uncaught async errors, so console output and error widgets stay as
/// they were. Returns a callback that puts the previous handlers back.
VoidCallback installAppErrorHandlers(AppErrorReporter reporter) {
  final dispatcher = PlatformDispatcher.instance;
  final previousFlutterHandler = FlutterError.onError;
  final previousPlatformHandler = dispatcher.onError;

  FlutterError.onError = (details) {
    reporter.report(
      details.exception,
      details.stack ?? StackTrace.empty,
      context: _describeFlutterErrorContext(details),
      // Silent errors (such as a failed network image) are expected noise.
      fatal: !details.silent,
    );
    previousFlutterHandler?.call(details);
  };
  dispatcher.onError = (error, stack) {
    reporter.report(error, stack, context: 'uncaught async error', fatal: true);
    // Without an earlier handler, false keeps the engine's default handling,
    // which logs the error.
    return previousPlatformHandler?.call(error, stack) ?? false;
  };

  return () {
    FlutterError.onError = previousFlutterHandler;
    dispatcher.onError = previousPlatformHandler;
  };
}

String? _describeFlutterErrorContext(FlutterErrorDetails details) {
  final library = details.library;
  final context = details.context?.toDescription();
  if (context == null || context.isEmpty) {
    return library;
  }
  return library == null ? context : '$context ($library)';
}
