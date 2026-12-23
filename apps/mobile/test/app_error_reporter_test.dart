import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/diagnostics/error_report_redaction.dart';
import 'package:mbc_walkwith/core/diagnostics/unexpected_error_reporting.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';

void main() {
  test('only failures the screen does not explain are reported', () {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    for (final error in <Object>[
      const ApiError(message: 'Network request failed'),
      const MemberSignInRequired(),
      StateError('broken'),
    ]) {
      reporter.reportUnlessExpected(
        error,
        StackTrace.current,
        context: 'saving',
      );
    }

    expect(reporter.recentReports.single.errorType, 'StateError');
  });

  test('an error is reported once to each reporter', () {
    final first = LocalAppErrorReporter(logToConsole: false);
    final second = LocalAppErrorReporter(logToConsole: false);
    final error = StateError('broken');

    for (final reporter in [first, first, second, second]) {
      reporter.reportUnlessExpected(error, StackTrace.current, context: 'x');
    }

    expect(first.recentReports, hasLength(1));
    expect(second.recentReports, hasLength(1));
  });

  group('LocalAppErrorReporter', () {
    test('keeps only the most recent reports, oldest first', () {
      final reporter = LocalAppErrorReporter(capacity: 3, logToConsole: false);

      for (var i = 1; i <= 5; i++) {
        reporter.report(StateError('failure $i'), StackTrace.empty);
      }

      expect(reporter.recentReports.map((report) => report.description), [
        'Bad state: failure 3',
        'Bad state: failure 4',
        'Bad state: failure 5',
      ]);
    });

    test('records context, severity, type, time and stack', () {
      final time = DateTime.utc(2026, 1, 2, 3, 4, 5);
      final reporter = LocalAppErrorReporter(
        logToConsole: false,
        clock: () => time,
      );

      reporter.report(
        const FormatException('bad input'),
        StackTrace.fromString('#0      main (package:app/main.dart:1:1)'),
        context: 'loading a pack',
        fatal: true,
      );

      final report = reporter.recentReports.single;
      expect(report.time, time);
      expect(report.fatal, isTrue);
      expect(report.context, 'loading a pack');
      expect(report.errorType, 'FormatException');
      expect(report.description, 'FormatException: bad input');
      expect(report.stack, contains('package:app/main.dart'));
    });

    test('prints reports only when logging to the console', () {
      final printed = <String?>[];
      final originalDebugPrint = debugPrint;
      debugPrint = (message, {wrapWidth}) => printed.add(message);
      addTearDown(() => debugPrint = originalDebugPrint);

      LocalAppErrorReporter(logToConsole: false)
          .report(StateError('quiet'), StackTrace.empty);
      expect(printed, isEmpty);

      LocalAppErrorReporter(logToConsole: true)
          .report(StateError('loud'), StackTrace.empty, context: 'testing');
      expect(printed.single, contains('(testing): Bad state: loud'));
    });

    test('never stores member personal data', () {
      final reporter = LocalAppErrorReporter(logToConsole: false);
      const profileJson =
          '{"id": "member-1", "email": "member@example.com", "phone": "555"';

      try {
        jsonDecode(profileJson);
      } on FormatException catch (error, stack) {
        reporter.report(error, stack);
      }
      reporter.report(
        StateError(
          'GET https://api.example.org/v1/member/me?token=abc failed for '
          'member@example.com with Authorization: Bearer secret-token-value',
        ),
        StackTrace.empty,
        context: 'sending {email: member@example.com, name: Member}',
      );

      final text = reporter.recentReports
          .map((report) => '${report.description} ${report.context}')
          .join('\n');
      expect(text, isNot(contains('member@example.com')));
      expect(text, isNot(contains('secret-token-value')));
      expect(text, isNot(contains('token=abc')));
      expect(text, isNot(contains('555')));
      expect(text, contains('/v1/member/me?<redacted>'));
    });
  });

  group('redactForReport', () {
    test('removes tokens, secrets and long opaque values', () {
      final jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJtZW1iZXIifQ.c2lnbmF0dXJl';
      final pushToken = 'a' * 60;

      final redacted = redactForReport(
        'jwt $jwt accessToken: "opaque-1" password=hunter2 push $pushToken',
      );

      expect(redacted, isNot(contains(jwt)));
      expect(redacted, isNot(contains('opaque-1')));
      expect(redacted, isNot(contains('hunter2')));
      expect(redacted, isNot(contains(pushToken)));
    });

    test('drops nested map and JSON bodies', () {
      final redacted = redactForReport(
        'decoded {"displayName": "Member Name", "address": {"city": "Town"}} '
        'and {roles: [member], phone: 555}',
      );

      expect(redacted, isNot(contains('Member Name')));
      expect(redacted, isNot(contains('555')));
      expect(redacted, 'decoded <object> and <object>');
    });

    test('keeps ordinary diagnostics and request ids', () {
      const text =
          'ApiError (500) code=internal: Server error '
          'requestId=6f1c2a9e-4b7d-4c1e-9a52-0f3e8d7c6b5a';

      expect(redactForReport(text), text);
    });

    test('cuts long text', () {
      expect(redactForReport('x ' * 400, maxLength: 20), hasLength(21));
    });
  });
}
