import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The App's support directory. `main.dart` resolves it once at startup and
/// passes it in by override, so data objects that keep files there (content
/// packs, the sermon audio cache) never ask the platform plugin themselves.
final applicationSupportDirectoryProvider = Provider<Directory>(
  (ref) => throw UnimplementedError(
    'The application support directory must be overridden at startup.',
  ),
);
