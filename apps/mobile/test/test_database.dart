import 'package:drift/drift.dart';
import 'package:drift_sqflite/drift_sqflite.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

bool _isSqfliteFfiReady = false;

QueryExecutor openTestDatabaseConnection() {
  if (!_isSqfliteFfiReady) {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfiNoIsolate;
    _isSqfliteFfiReady = true;
  }
  // Screens query and watch Drift during build. Widget tests run on fake time,
  // which never delivers replies from a background isolate, so SQLite runs on
  // the test isolate (no-isolate factory) and Drift closes streams without
  // its deferred timers; otherwise a pending query or timer keeps
  // `AppDatabase.close()` waiting forever.
  return DatabaseConnection(
    SqfliteQueryExecutor(path: inMemoryDatabasePath, singleInstance: false),
    closeStreamsSynchronously: true,
  );
}
