import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_app_locale.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';

import 'member_session_repository_fakes.dart';

void main() {
  test('a profile save sends only the changed fields', () async {
    final dio = MemberSessionDio.success();
    final repository = MemberSessionRepository(
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      apiClient: ApiClient(config: normalConfig, dio: dio.instance),
      storage: MemberSessionStorage(
        FakeSessionStore()
          ..accessToken = 'member-token'
          ..memberProfileJson = jsonEncode(memberJson),
      ),
    );

    await repository.updateProfile(cachedSession('member-token'), {
      MemberProfileField.phone: '  626 555 0100 ',
      MemberProfileField.address: '   ',
      MemberProfileField.baptizedYear: null,
    });

    expect(dio.lastPath, '/member/profile');
    // Fields the member did not change are left out, so the backend keeps
    // them; empty text and a null year clear a field.
    expect(dio.lastData, {
      'phone': '626 555 0100',
      'address': null,
      'baptizedYear': null,
    });
  });

  for (final body in <Object>[
    const {'data': <String, Object?>{}},
    const {
      'data': {'member': 'member-1'},
    },
    const {'data': 'saved'},
  ]) {
    test('a profile or language save answered with $body is a '
        'FormatException', () async {
      final sessionStore = FakeSessionStore()..accessToken = 'member-token';
      final repository = MemberSessionRepository(
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        apiClient: ApiClient(
          config: normalConfig,
          dio: MemberSessionDio.answer(statusCode: 200, body: body).instance,
        ),
        storage: MemberSessionStorage(sessionStore),
      );
      final session = cachedSession('member-token');

      await expectLater(
        repository.updateProfile(session, {
          MemberProfileField.displayName: 'Member',
        }),
        throwsFormatException,
      );
      await expectLater(
        repository.updateAppLocale(session, 'zh-Hans'),
        throwsFormatException,
      );
      expect(sessionStore.memberProfileJson, isNull);
    });
  }

  // The profile form refuses a blank name before a save, so the display name
  // is never sent empty or as null.
  test('the display name is sent trimmed, as text', () {
    expect(
      memberProfileChangesRequest({
        MemberProfileField.displayName: '  Member  ',
        MemberProfileField.faithStartYear: 2001,
        MemberProfileField.joinedChurchAt: '2020-01-05',
      }),
      {
        'displayName': 'Member',
        'faithStartYear': 2001,
        'joinedChurchAt': '2020-01-05',
      },
    );
  });
}
