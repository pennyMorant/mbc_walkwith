import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

import '../diagnostics/app_error_reporter.dart';

final deviceTimeZoneProvider = Provider<DeviceTimeZone>((ref) {
  return PlatformDeviceTimeZone(
    errorReporter: ref.watch(appErrorReporterProvider),
  );
});

/// The time zone the device is set to, as an IANA location, so a
/// notification can repeat at the same wall-clock time across
/// daylight-saving changes.
abstract interface class DeviceTimeZone {
  /// The device's zone now, or null when the device cannot name it or names
  /// one the bundled time zone database does not have.
  Future<tz.Location?> current();
}

class PlatformDeviceTimeZone implements DeviceTimeZone {
  PlatformDeviceTimeZone({
    required AppErrorReporter errorReporter,
    Future<String> Function()? readZoneName,
  }) : _errorReporter = errorReporter,
       _readZoneName = readZoneName ?? _readPlatformZoneName;

  final AppErrorReporter _errorReporter;
  final Future<String> Function() _readZoneName;

  static Future<String> _readPlatformZoneName() async {
    return (await FlutterTimezone.getLocalTimezone()).identifier;
  }

  @override
  Future<tz.Location?> current() async {
    try {
      final name = await _readZoneName();
      // The full database: iOS still reports some zones by their older
      // names, such as Asia/Calcutta, which the smaller default one drops.
      if (!tz.timeZoneDatabase.isInitialized) {
        tz_data.initializeTimeZones();
      }
      return tz.getLocation(name);
    } on PlatformException catch (error, stack) {
      _reportUnknownZone(error, stack);
    } on tz.LocationNotFoundException catch (error, stack) {
      _reportUnknownZone(error, stack);
    }
    return null;
  }

  // The caller still schedules from the device clock's current offset, so
  // the zone going unknown is reported rather than shown.
  void _reportUnknownZone(Object error, StackTrace stack) {
    _errorReporter.report(
      error,
      stack,
      context: 'reading the device time zone',
    );
  }
}
