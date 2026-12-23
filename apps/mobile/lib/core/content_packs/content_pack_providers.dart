import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../diagnostics/app_error_reporter.dart';
import '../storage/application_directories.dart';
import 'content_pack_manager.dart';

final contentPackManagerProvider = Provider<ContentPackManager>((ref) {
  final manager = ContentPackManager(
    rootDirectory: ref.watch(applicationSupportDirectoryProvider),
    errorReporter: ref.watch(appErrorReporterProvider),
    dio: Dio(),
  );
  ref.onDispose(() {
    unawaited(manager.closeAll());
  });
  return manager;
});
