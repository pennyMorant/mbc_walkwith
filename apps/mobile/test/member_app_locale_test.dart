import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_app_locale.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';

import 'member_session_repository_fakes.dart';

void main() {
  group('the App content locale', () {
    test('is the language the App shows, not the first device language', () {
      String contentFor(List<Locale> device) =>
          contentLocaleFor(appLocaleFor(device));

      expect(
        contentFor([
          const Locale.fromSubtags(
            languageCode: 'zh',
            scriptCode: 'Hans',
            countryCode: 'CN',
          ),
        ]),
        'zh-Hans',
      );
      expect(
        contentFor([
          const Locale.fromSubtags(
            languageCode: 'zh',
            scriptCode: 'Hant',
            countryCode: 'TW',
          ),
        ]),
        'zh-Hant',
      );
      expect(
        contentFor([const Locale('ja', 'JP'), const Locale('es', 'MX')]),
        'es',
      );
      expect(contentFor([const Locale('fr', 'FR')]), 'en');
    });

    test('lets a script decide Chinese before a region', () {
      expect(
        contentLocaleFor(
          const Locale.fromSubtags(
            languageCode: 'zh',
            scriptCode: 'Hans',
            countryCode: 'HK',
          ),
        ),
        'zh-Hans',
      );
      expect(contentLocaleFor(const Locale('zh', 'TW')), 'zh-Hant');
      expect(contentLocaleFor(const Locale('zh', 'SG')), 'zh-Hans');
    });

    test('reads a Chinese device language without a script by its region', () {
      Locale shown(Locale device) => appLocaleFor([device]);
      const traditional = Locale.fromSubtags(
        languageCode: 'zh',
        scriptCode: 'Hant',
      );
      const simplified = Locale.fromSubtags(
        languageCode: 'zh',
        scriptCode: 'Hans',
      );

      expect(shown(const Locale('zh', 'TW')), traditional);
      expect(shown(const Locale('zh', 'HK')), traditional);
      expect(shown(const Locale('zh', 'MO')), traditional);
      expect(shown(const Locale('zh', 'CN')), simplified);
      expect(shown(const Locale('zh')), simplified);
      expect(contentLocaleFor(shown(const Locale('zh', 'TW'))), 'zh-Hant');
      expect(
        contentLocaleFor(
          shown(
            const Locale.fromSubtags(
              languageCode: 'zh',
              scriptCode: 'Hans',
              countryCode: 'HK',
            ),
          ),
        ),
        'zh-Hans',
      );
    });

    test('is a content locale on every request, never a device tag', () async {
      final dio = Dio(BaseOptions(baseUrl: normalConfig.apiBaseUrl));
      final client = ApiClient(config: normalConfig, dio: dio);
      final sent = <String?>[];
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            sent.add(options.headers['accept-language'] as String?);
            handler.resolve(
              Response<Object?>(
                requestOptions: options,
                statusCode: 200,
                data: const {'data': <String, Object?>{}},
              ),
            );
          },
        ),
      );

      await client.getJsonMap('/settings');

      // A content locale the backend reads, never a device tag such as
      // zh-Hans-CN that it once read as English. Tests cannot set the
      // device's languages, so the mapping itself is checked above.
      expect(sent.single, isIn(['en', 'es', 'zh-Hans', 'zh-Hant']));
    });

    test('follows a language change for the next request', () async {
      // The App's own client, so its Dio reaches a real local server.
      final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      addTearDown(server.close);
      final sent = <String?>[];
      server.listen((request) {
        sent.add(request.headers.value('accept-language'));
        request.response
          ..headers.contentType = ContentType.json
          ..write(jsonEncode({'data': <String, Object?>{}}))
          ..close();
      });
      final container = ProviderContainer.test(
        overrides: [
          appConfigProvider.overrideWithValue(
            AppConfig(
              apiBaseUrl: 'http://127.0.0.1:${server.port}/v1',
              useMockRemoteData: false,
            ),
          ),
        ],
      );
      final client = container.read(apiClientProvider);
      final locales = container.read(appContentLocaleProvider.notifier);

      locales.followDeviceLocales(const [Locale('es')]);
      await client.getJsonMap('/settings');
      locales.followDeviceLocales(const [
        Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
      ]);
      await client.getJsonMap('/settings');

      expect(sent, ['es', 'zh-Hant']);
    });
  });

  group('the member app locale', () {
    test(
      'is saved once when it differs from the language the App shows',
      () async {
        final backend = _ProfileBackend();
        final container = _container(backend, locale: 'zh-Hans');
        container.listen(memberAppLocaleSyncProvider, (_, _) {});

        await container.read(memberSessionProvider.future);
        await waitUntil(
          () =>
              container.read(memberSessionProvider).value?.member.appLocale ==
              'zh-Hans',
        );
        await _settle();

        expect(backend.patches, [
          {'appLocale': 'zh-Hans'},
        ]);
      },
    );

    test('follows a change of the App content locale', () async {
      final backend = _ProfileBackend();
      final container = _container(backend, locale: 'en');
      final sync = container.read(memberAppLocaleSyncProvider);
      container.listen(memberAppLocaleSyncProvider, (_, _) {});
      await container.read(memberSessionProvider.future);
      await _settle();
      expect(backend.patches, isEmpty);

      container.read(appContentLocaleProvider.notifier).followDeviceLocales(
        const [Locale('es')],
      );
      await sync.save();

      expect(backend.patches, [
        {'appLocale': 'es'},
      ]);
    });

    test('is not asked again when the backend keeps another locale', () async {
      final backend = _ProfileBackend()..ignoresLocale = true;
      final container = _container(backend, locale: 'es');
      container.listen(memberAppLocaleSyncProvider, (_, _) {});

      await container.read(memberSessionProvider.future);
      await waitUntil(() => backend.patches.isNotEmpty);
      await _settle();

      expect(backend.patches, hasLength(1));
    });

    test('a failed save is not reported and is tried again later', () async {
      final backend = _ProfileBackend()..failing = true;
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final container = _container(backend, locale: 'es', reporter: reporter);
      container.listen(memberAppLocaleSyncProvider, (_, _) {});
      await container.read(memberSessionProvider.future);
      await waitUntil(() => backend.patches.isNotEmpty);
      await _settle();

      backend.failing = false;
      await container.read(memberAppLocaleSyncProvider).save();

      expect(backend.patches, hasLength(2));
      expect(reporter.recentReports, isEmpty);
      expect(
        container.read(memberSessionProvider).value?.member.appLocale,
        'es',
      );
    });

    test('saved by the backend but not stored on the device is reported '
        'once and not sent again', () async {
      final backend = _ProfileBackend();
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final container = _container(
        backend,
        locale: 'es',
        reporter: reporter,
        profileWriteFails: true,
      );
      final sync = container.read(memberAppLocaleSyncProvider);
      container.listen(memberAppLocaleSyncProvider, (_, _) {});
      await container.read(memberSessionProvider.future);
      await waitUntil(() => backend.patches.isNotEmpty);
      await _settle();
      await sync.save();

      expect(backend.patches, hasLength(1));
      expect(
        container.read(memberSessionProvider).value?.member.appLocale,
        'es',
      );
      expect(reporter.recentReports.map((report) => report.context), [
        'storing the saved member profile',
      ]);
    });
  });
}

ProviderContainer _container(
  _ProfileBackend backend, {
  required String locale,
  AppErrorReporter? reporter,
  bool profileWriteFails = false,
}) {
  final sessionStore = FakeSessionStore()
    ..accessToken = 'member-token'
    ..memberProfileJson = jsonEncode(memberJson)
    ..profileWriteFails = profileWriteFails;
  final apiClient = ApiClient(config: normalConfig, dio: backend.dio);
  final container = ProviderContainer.test(
    retry: (_, _) => null,
    overrides: [
      apiClientProvider.overrideWithValue(apiClient),
      if (reporter != null)
        appErrorReporterProvider.overrideWithValue(reporter),
      appContentLocaleProvider.overrideWithBuild((_, _) => locale),
      memberSessionRepositoryProvider.overrideWithValue(
        MemberSessionRepository(
          errorReporter: reporter ?? LocalAppErrorReporter(logToConsole: false),
          apiClient: apiClient,
          storage: MemberSessionStorage(sessionStore),
        ),
      ),
    ],
  );
  return container;
}

Future<void> _settle() async {
  for (var turn = 0; turn < 10; turn += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// The member profile endpoints: `/member/auth/me` answers the stored
/// profile, and `PATCH /member/profile` saves the locale it is sent.
class _ProfileBackend {
  _ProfileBackend() {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (options.method == 'PATCH') {
            patches.add(Map<String, Object?>.from(options.data as Map));
            if (failing) {
              handler.reject(
                DioException(
                  requestOptions: options,
                  type: DioExceptionType.connectionError,
                ),
              );
              return;
            }
            if (!ignoresLocale) {
              member = {...member, ...patches.last};
            }
          }
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: {
                'data': {'member': member},
                'meta': <String, Object?>{},
              },
            ),
          );
        },
      ),
    );
  }

  final Dio dio = Dio(BaseOptions(baseUrl: normalConfig.apiBaseUrl));
  final List<Map<String, Object?>> patches = [];
  Map<String, Object?> member = memberJson;
  bool ignoresLocale = false;
  bool failing = false;
}
