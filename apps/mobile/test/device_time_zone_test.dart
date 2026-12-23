import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/platform/device_time_zone.dart';

void main() {
  (PlatformDeviceTimeZone, LocalAppErrorReporter) zoneNamed(
    Future<String> Function() readZoneName,
  ) {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    return (
      PlatformDeviceTimeZone(
        errorReporter: reporter,
        readZoneName: readZoneName,
      ),
      reporter,
    );
  }

  test('names the device zone from the time zone database', () async {
    final (timeZone, reporter) = zoneNamed(() async => 'America/Los_Angeles');

    final zone = await timeZone.current();

    expect(zone?.name, 'America/Los_Angeles');
    expect(
      zone?.timeZone(DateTime.utc(2027, 1, 12).millisecondsSinceEpoch).offset,
      const Duration(hours: -8),
    );
    expect(reporter.recentReports, isEmpty);
  });

  test('knows the older zone names iOS still reports', () async {
    final (timeZone, reporter) = zoneNamed(() async => 'Asia/Calcutta');

    expect((await timeZone.current())?.name, 'Asia/Calcutta');
    expect(reporter.recentReports, isEmpty);
  });

  test('a zone the database does not have is reported as unknown', () async {
    final (timeZone, reporter) = zoneNamed(() async => 'GMT+05:30');

    expect(await timeZone.current(), isNull);
    expect(
      reporter.recentReports.single.context,
      'reading the device time zone',
    );
  });

  test('a device that cannot name its zone is reported as unknown', () async {
    final (timeZone, reporter) = zoneNamed(
      () => Future.error(PlatformException(code: 'unavailable')),
    );

    expect(await timeZone.current(), isNull);
    expect(
      reporter.recentReports.single.context,
      'reading the device time zone',
    );
  });
}
