import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../diagnostics/app_error_reporter.dart';
import '../storage/application_directories.dart';
import 'content_pack_manager.dart';
import 'content_pack_models.dart';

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

final biblePackDescriptorsProvider =
    FutureProvider<List<ContentPackDescriptor>>((ref) {
      return ref
          .watch(contentPackManagerProvider)
          .listPacks(kind: ContentPackKind.bibleText);
    });

final contentPackDescriptorProvider =
    FutureProvider.family<ContentPackDescriptor?, String>((ref, packId) {
      return ref.watch(contentPackManagerProvider).getDescriptor(packId);
    });
