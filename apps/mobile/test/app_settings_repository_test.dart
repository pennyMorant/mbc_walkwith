import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';

void main() {
  test('unavailable settings fail closed for backend-owned entries', () {
    expect(AppSettings.unavailable.memberRegistrationOpen, isFalse);
    expect(AppSettings.unavailable.givingEnabled, isFalse);
    expect(AppSettings.unavailable.prayerEnabled, isFalse);
  });

  test('API settings repository maps public settings', () async {
    final repository = _repositoryWithResponse({
      'data': {
        'items': [
          {'key': 'member.registrationMode', 'value': 'open'},
          {'key': 'features.givingEnabled', 'value': true},
        ],
      },
    });

    final settings = await repository.getSettings();

    expect(settings.memberRegistrationOpen, isTrue);
    expect(settings.givingEnabled, isTrue);
  });

  test('a feature switch is on only when its value is true', () {
    for (final (value, enabled) in [
      (true, true),
      (false, false),
      ('true', false),
      (1, false),
      (null, false),
    ]) {
      final settings = AppSettings.fromSettingMap({
        'features.prayerEnabled': value,
        'features.givingEnabled': value,
      });
      expect(settings.prayerEnabled, enabled, reason: '$value');
      expect(settings.givingEnabled, enabled, reason: '$value');
    }
    final missing = AppSettings.fromSettingMap(const {});
    expect(missing.prayerEnabled, isTrue);
    expect(missing.givingEnabled, isTrue);
  });

  test('registration is open exactly when the backend accepts it', () {
    // The backend reads any value but closed and admin_only as open
    // (MemberAuthService.getRegistrationSettings).
    for (final (value, open) in <(Object?, bool)>[
      ('open', true),
      ('closed', false),
      ('admin_only', false),
      ('invite_only', true),
      ('', true),
      (null, true),
      (false, true),
    ]) {
      final settings = AppSettings.fromSettingMap({
        'member.registrationMode': value,
      });
      expect(settings.memberRegistrationOpen, open, reason: '$value');
    }
    for (final (value, mode) in [
      ('open', MemberRegistrationMode.open),
      ('closed', MemberRegistrationMode.closed),
      ('admin_only', MemberRegistrationMode.adminOnly),
    ]) {
      final settings = AppSettings.fromSettingMap({
        'member.registrationMode': value,
      });
      expect(settings.memberRegistrationMode, mode, reason: value);
    }
  });

  test('API settings repository rejects malformed envelopes', () async {
    final repository = _repositoryWithResponse({
      'data': {
        'items': ['not-a-setting'],
      },
    });

    await expectLater(repository.getSettings(), throwsFormatException);
  });
}

ApiAppSettingsRepository _repositoryWithResponse(
  Map<String, Object?> response,
) {
  final dio = Dio(BaseOptions(baseUrl: _config.apiBaseUrl));
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) {
        handler.resolve(
          Response<Object?>(
            requestOptions: options,
            statusCode: 200,
            data: response,
          ),
        );
      },
    ),
  );
  return ApiAppSettingsRepository(
    apiClient: ApiClient(config: _config, dio: dio),
  );
}

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
);
