import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';

void main() {
  AppConfig resolve({
    required bool isDebugBuild,
    String apiBaseUrl = '',
    bool useMockRemoteData = false,
    bool debugMemberAuthBypass = false,
    String debugMemberAccessToken = '',
  }) {
    return AppConfig.resolve(
      isDebugBuild: isDebugBuild,
      apiBaseUrl: apiBaseUrl,
      useMockRemoteData: useMockRemoteData,
      debugMemberAuthBypass: debugMemberAuthBypass,
      debugMemberAccessToken: debugMemberAccessToken,
    );
  }

  Matcher configError(String text) {
    return throwsA(
      isA<AppConfigException>().having(
        (error) => error.message,
        'message',
        contains(text),
      ),
    );
  }

  group('API base URL', () {
    test('debug builds fall back to the local API', () {
      expect(
        resolve(isDebugBuild: true).apiBaseUrl,
        'http://localhost:3020/v1',
      );
    });

    test('debug builds accept an http or https API', () {
      expect(
        resolve(
          isDebugBuild: true,
          apiBaseUrl: 'http://10.0.2.2:3020/v1',
        ).apiBaseUrl,
        'http://10.0.2.2:3020/v1',
      );
      expect(
        resolve(
          isDebugBuild: true,
          apiBaseUrl: ' https://api.example.org/v1 ',
        ).apiBaseUrl,
        'https://api.example.org/v1',
      );
    });

    test('release and profile builds require API_BASE_URL', () {
      expect(() => resolve(isDebugBuild: false), configError('API_BASE_URL'));
      expect(
        () => resolve(isDebugBuild: false, apiBaseUrl: '   '),
        configError('required'),
      );
    });

    test('release and profile builds require https', () {
      expect(
        () => resolve(
          isDebugBuild: false,
          apiBaseUrl: 'http://localhost:3020/v1',
        ),
        configError('https'),
      );
      expect(
        resolve(
          isDebugBuild: false,
          apiBaseUrl: 'https://api.example.org/v1',
        ).apiBaseUrl,
        'https://api.example.org/v1',
      );
    });

    test('rejects values that are not absolute http(s) URLs', () {
      for (final value in [
        'api.example.org/v1',
        'ftp://api.example.org',
        '/v1',
      ]) {
        expect(
          () => resolve(isDebugBuild: true, apiBaseUrl: value),
          configError('absolute http(s) URL'),
          reason: value,
        );
      }
    });
  });

  group('mock remote data', () {
    test('debug builds may use mock remote data', () {
      expect(
        resolve(isDebugBuild: true, useMockRemoteData: true).useMockRemoteData,
        isTrue,
      );
    });

    test('release and profile builds reject mock remote data', () {
      expect(
        () => resolve(
          isDebugBuild: false,
          apiBaseUrl: 'https://api.example.org/v1',
          useMockRemoteData: true,
        ),
        configError('USE_MOCK_REMOTE_DATA'),
      );
      expect(
        resolve(
          isDebugBuild: false,
          apiBaseUrl: 'https://api.example.org/v1',
        ).useMockRemoteData,
        isFalse,
      );
    });
  });

  group('debug member auth bypass', () {
    test('is off unless DEBUG_MEMBER_AUTH_BYPASS opts in', () {
      expect(resolve(isDebugBuild: true).debugMemberAuthBypass, isFalse);
      expect(
        resolve(
          isDebugBuild: true,
          debugMemberAuthBypass: true,
        ).debugMemberAuthBypass,
        isTrue,
      );
    });

    test('is ignored outside debug builds', () {
      expect(
        resolve(
          isDebugBuild: false,
          apiBaseUrl: 'https://api.example.org/v1',
          debugMemberAuthBypass: true,
        ).debugMemberAuthBypass,
        isFalse,
      );
    });

    test('uses the default debug token when none is given', () {
      expect(
        resolve(isDebugBuild: true).debugMemberAccessToken,
        'mbc-debug-member-access',
      );
      expect(
        resolve(
          isDebugBuild: true,
          debugMemberAccessToken: 'local-token',
        ).debugMemberAccessToken,
        'local-token',
      );
    });
  });

  test('a debug build without defines starts as a guest on the local API', () {
    // flutter test runs a debug build with no --dart-define values.
    final config = AppConfig.fromEnvironment();

    expect(config.debugMemberAuthBypass, isFalse);
    expect(config.apiBaseUrl, 'http://localhost:3020/v1');
    expect(config.useMockRemoteData, isFalse);
  });
}
