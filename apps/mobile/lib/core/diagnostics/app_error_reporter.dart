import 'dart:collection';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'error_report_redaction.dart';

/// The reporter for errors the App catches or that reach the global handlers.
/// `main.dart` overrides it with the instance it installed in
/// `installAppErrorHandlers`; the default only serves tests.
final appErrorReporterProvider = Provider<AppErrorReporter>((ref) {
  return LocalAppErrorReporter();
});

/// Records an error the App could not handle where it happened.
///
/// The crash platform is not chosen yet; an implementation that sends reports
/// off the device must build them with `describeErrorForReport` and
/// `redactForReport` so no member personal data leaves the device.
abstract interface class AppErrorReporter {
  /// [context] says what the App was doing. [fatal] marks errors no code
  /// caught (they reached `FlutterError.onError` or the platform dispatcher).
  void report(
    Object error,
    StackTrace stack, {
    String? context,
    bool fatal = false,
  });
}

/// One redacted error report.
@immutable
class AppErrorReport {
  const AppErrorReport({
    required this.time,
    required this.fatal,
    required this.context,
    required this.errorType,
    required this.description,
    required this.stack,
  });

  factory AppErrorReport.from(
    Object error,
    StackTrace stack, {
    required DateTime time,
    String? context,
    bool fatal = false,
  }) {
    return AppErrorReport(
      time: time,
      fatal: fatal,
      context: context == null ? null : redactForReport(context),
      errorType: error.runtimeType.toString(),
      description: describeErrorForReport(error),
      stack: stackForReport(stack),
    );
  }

  final DateTime time;
  final bool fatal;
  final String? context;
  final String errorType;
  final String description;
  final String stack;

  String toLogString() {
    final where = context == null ? '' : ' ($context)';
    return '[AppErrorReporter] ${fatal ? 'fatal' : 'error'}$where: '
        '$description\n$stack';
  }
}

/// Keeps the most recent [capacity] reports in memory and, in debug builds,
/// prints each one with `debugPrint`. Nothing leaves the device.
class LocalAppErrorReporter implements AppErrorReporter {
  LocalAppErrorReporter({
    this.capacity = 20,
    this.logToConsole = kDebugMode,
    DateTime Function()? clock,
  }) : assert(capacity > 0),
       _clock = clock ?? DateTime.now;

  final int capacity;
  final bool logToConsole;
  final DateTime Function() _clock;
  final ListQueue<AppErrorReport> _reports = ListQueue<AppErrorReport>();

  /// Oldest first.
  List<AppErrorReport> get recentReports => List.unmodifiable(_reports);

  @override
  void report(
    Object error,
    StackTrace stack, {
    String? context,
    bool fatal = false,
  }) {
    final entry = AppErrorReport.from(
      error,
      stack,
      time: _clock(),
      context: context,
      fatal: fatal,
    );
    _reports.addLast(entry);
    while (_reports.length > capacity) {
      _reports.removeFirst();
    }
    if (logToConsole) {
      debugPrint(entry.toLogString());
    }
  }
}
