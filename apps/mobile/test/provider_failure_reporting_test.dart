import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/diagnostics/provider_failure_reporting.dart';
import 'package:mbc_walkwith/core/diagnostics/unexpected_error_reporting.dart';

final _broken = FutureProvider<int>((ref) async {
  throw FormatException('Expected "status" to be a known value');
});

final _offline = FutureProvider<int>(
  (ref) async => throw ApiError(
    message: 'Network request failed',
    code: ApiError.networkRequestFailedCode,
  ),
);

final _dependsOnBroken = FutureProvider<int>(
  (ref) async => await ref.watch(_broken.selectAsync((value) => value)) + 1,
);

final _dependsOnOffline = FutureProvider<int>(
  (ref) async => await ref.watch(_offline.selectAsync((value) => value)) + 1,
);

void main() {
  late LocalAppErrorReporter reporter;
  late ProviderContainer container;

  setUp(() {
    reporter = LocalAppErrorReporter(logToConsole: false);
    container = ProviderContainer.test(
      retry: (_, _) => null,
      observers: [ProviderFailureReporter(reporter)],
    );
  });

  test('a provider that breaks is reported once, with its type', () async {
    await expectLater(container.read(_broken.future), throwsFormatException);

    expect(reporter.recentReports, hasLength(1));
    expect(reporter.recentReports.single.errorType, 'FormatException');
    expect(reporter.recentReports.single.context, startsWith('loading '));
  });

  test('a failure that reaches dependents is still reported once', () async {
    await expectLater(
      container.read(_dependsOnBroken.future),
      throwsA(anything),
    );
    await expectLater(container.read(_broken.future), throwsFormatException);

    expect(reporter.recentReports, hasLength(1));
    expect(reporter.recentReports.single.errorType, 'FormatException');
  });

  test('an expected failure is not reported, wrapped or not', () async {
    await expectLater(
      container.read(_dependsOnOffline.future),
      throwsA(anything),
    );

    expect(reporter.recentReports, isEmpty);
  });

  test(
    'a catch that reports what a provider already reported adds nothing',
    () async {
      Object? caught;
      StackTrace? stack;
      try {
        await container.read(_dependsOnBroken.future);
      } catch (error, errorStack) {
        caught = error;
        stack = errorStack;
      }
      reporter.reportUnlessExpected(caught!, stack!, context: 'saving');

      expect(reporter.recentReports, hasLength(1));
    },
  );
}
