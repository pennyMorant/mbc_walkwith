import 'dart:async';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';

/// Every test starts like a fresh install: secure storage is readable and
/// empty. A test that does not override the member session then restores to
/// a guest, as the App does on a new device, instead of waiting forever on a
/// platform channel that no test answers.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  await testMain();
}
