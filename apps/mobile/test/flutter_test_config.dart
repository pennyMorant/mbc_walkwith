import 'dart:async';
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';

/// Every test starts like a fresh install: secure storage is readable and
/// empty, and the App's temporary directory is an empty directory. A test
/// that does not override the member session then restores to a guest, as
/// the App does on a new device, and sign-out's cleanup of temporary
/// statement files runs, instead of waiting forever on or failing at a
/// platform channel that no test answers.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  final temporaryDirectory = Directory.systemTemp.createTempSync(
    'mbc_walkwith_test_',
  );
  PathProviderPlatform.instance = _TemporaryPathProvider(
    temporaryDirectory.path,
  );
  tearDownAll(() => temporaryDirectory.delete(recursive: true));
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  await testMain();
}

/// Answers only the temporary directory; every other path stays
/// unimplemented, as no test needs it.
class _TemporaryPathProvider extends PathProviderPlatform {
  _TemporaryPathProvider(this._temporaryPath);

  final String _temporaryPath;

  @override
  Future<String?> getTemporaryPath() async => _temporaryPath;
}
