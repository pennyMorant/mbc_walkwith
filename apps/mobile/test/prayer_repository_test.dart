import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';

void main() {
  test('fetches public prayer requests without bearer auth', () async {
    final dio = _PrayerDio();
    final repository = ApiPrayerRepository(
      apiClient: ApiClient(config: _testAppConfig, dio: dio.instance),
    );

    final page = await repository.fetchPublicRequests();
    final requests = page.items;

    expect(page.nextCursor, 'cursor-1');
    expect(requests, hasLength(1));
    expect(requests.single.id, 'public-prayer');
    expect(requests.single.visibility, PrayerVisibility.public);
    expect(dio.requests.single.path, '/prayer-requests?limit=20');
    expect(dio.requests.single.authorization, isNull);
  });

  test('fetches the shared page after a cursor with bearer auth', () async {
    final dio = _PrayerDio();
    final repository = ApiPrayerRepository(
      apiClient: ApiClient(config: _testAppConfig, dio: dio.instance),
    );

    final page = await repository.fetchSharedRequests(
      _memberSession,
      cursor: 'cursor-1',
    );

    expect(page.items.single.id, 'shared-prayer');
    expect(page.items.single.status, PrayerStatus.approved);
    expect(page.nextCursor, isNull);
    expect(
      dio.requests.single.path,
      '/member/prayer-requests/shared?limit=20&cursor=cursor-1',
    );
    expect(dio.requests.single.authorization, 'Bearer member-token');
  });

  test('reads every page of the member\'s own requests', () async {
    final dio = _PrayerDio();
    final repository = ApiPrayerRepository(
      apiClient: ApiClient(config: _testAppConfig, dio: dio.instance),
    );

    final requests = await repository.fetchOwnRequests(_memberSession);

    expect(requests.map((request) => request.id), [
      'own-prayer',
      'shared-prayer',
    ]);
    expect(dio.requests.map((request) => request.path), [
      '/member/prayer-requests?limit=100',
      '/member/prayer-requests?limit=100&cursor=own-2',
    ]);
    expect(
      dio.requests.every(
        (request) => request.authorization == 'Bearer member-token',
      ),
      isTrue,
    );
  });

  test('submits guest and member prayer requests to backend API', () async {
    final dio = _PrayerDio();
    final repository = ApiPrayerRepository(
      apiClient: ApiClient(config: _testAppConfig, dio: dio.instance),
    );

    final guestRequest = await repository.submitRequest(
      clientRequestId: _guestSubmission,
      title: 'Guest prayer',
      body: 'Please pray for my family.',
      visibility: PrayerVisibility.private,
      submitterName: '  Guest  ',
    );
    final memberRequest = await repository.submitRequest(
      clientRequestId: _memberSubmission,
      title: 'Member prayer',
      body: 'Please pray for ministry.',
      visibility: PrayerVisibility.members,
      session: _memberSession,
    );

    expect(guestRequest.id, 'created-prayer');
    expect(memberRequest.id, 'created-prayer');
    expect(dio.requests.map((request) => request.path), [
      '/prayer-requests',
      '/prayer-requests',
    ]);
    expect(dio.requests.first.authorization, isNull);
    expect(dio.requests.last.authorization, 'Bearer member-token');
    expect(dio.requests.first.data, {
      'clientRequestId': _guestSubmission,
      'title': 'Guest prayer',
      'body': 'Please pray for my family.',
      'visibility': 'private',
      'submitterName': 'Guest',
    });
    expect(dio.requests.last.data, {
      'clientRequestId': _memberSubmission,
      'title': 'Member prayer',
      'body': 'Please pray for ministry.',
      'visibility': 'members',
    });
  });
}

const _guestSubmission = '6f1c2b8e-3d4a-4f5b-8c6d-7e8f9a0b1c2d';
const _memberSubmission = '0a1b2c3d-4e5f-4a6b-9c8d-7e6f5a4b3c2d';

class _PrayerDio {
  _PrayerDio() {
    instance.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          requests.add(
            _RecordedPrayerRequest(
              method: options.method,
              path: options.path,
              authorization: options.headers['authorization'] as String?,
              data: options.data,
            ),
          );
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: _responseFor(options),
            ),
          );
        },
      ),
    );
  }

  final Dio instance = Dio(BaseOptions(baseUrl: _testAppConfig.apiBaseUrl));
  final List<_RecordedPrayerRequest> requests = [];

  Map<String, Object?> _responseFor(RequestOptions options) {
    return switch (options.path) {
      '/prayer-requests?limit=20' => _page(_publicPrayerJson, 'cursor-1'),
      '/member/prayer-requests?limit=100' => _page(_ownPrayerJson, 'own-2'),
      '/member/prayer-requests?limit=100&cursor=own-2' => _page(
        _sharedPrayerFromOwnJson,
        null,
      ),
      '/member/prayer-requests/shared?limit=20&cursor=cursor-1' => _page(
        _sharedPrayerJson,
        null,
      ),
      '/prayer-requests' => const {
        'data': _createdPrayerJson,
        'meta': <String, Object?>{},
      },
      final path => throw StateError('Unexpected request: $path'),
    };
  }
}

Map<String, Object?> _page(Map<String, Object?> item, String? nextCursor) => {
  'data': {
    'items': [item],
    'nextCursor': nextCursor,
  },
  'meta': <String, Object?>{},
};

class _RecordedPrayerRequest {
  const _RecordedPrayerRequest({
    required this.method,
    required this.path,
    required this.authorization,
    required this.data,
  });

  final String method;
  final String path;
  final String? authorization;
  final Object? data;
}

const _publicPrayerJson = {
  'id': 'public-prayer',
  'title': 'Sunday thanksgiving',
  'body': 'Give thanks for answered prayer.',
  'visibility': 'public',
  'groupId': null,
  'status': 'approved',
  'submitterName': 'Prayer Team',
  'createdAt': '2026-06-21T16:00:00.000Z',
  'updatedAt': '2026-06-21T16:00:00.000Z',
};

const _ownPrayerJson = {
  'id': 'own-prayer',
  'title': 'Family care',
  'body': 'Please pray for family health.',
  'visibility': 'private',
  'groupId': null,
  'status': 'pending',
  'submitterName': 'Member',
  'createdAt': '2026-06-21T17:00:00.000Z',
  'updatedAt': '2026-06-21T17:00:00.000Z',
};

const _sharedPrayerJson = {
  'id': 'shared-prayer',
  'title': 'Group care',
  'body': 'Please pray for our fellowship group.',
  'visibility': 'group',
  'groupId': 'friday-fellowship',
  'status': 'approved',
  'submitterName': 'Group Member',
  'createdAt': '2026-06-21T18:00:00.000Z',
  'updatedAt': '2026-06-21T18:20:00.000Z',
};

const _sharedPrayerFromOwnJson = {
  'id': 'shared-prayer',
  'title': 'Group care from member list',
  'body': 'Please pray for the member-visible review state.',
  'visibility': 'group',
  'groupId': 'friday-fellowship',
  'status': 'pending',
  'submitterName': 'Group Member',
  'createdAt': '2026-06-21T18:00:00.000Z',
  'updatedAt': '2026-06-21T18:10:00.000Z',
};

const _createdPrayerJson = {
  'id': 'created-prayer',
  'title': 'Created prayer',
  'body': 'Created request body.',
  'visibility': 'private',
  'groupId': null,
  'status': 'pending',
  'submitterName': 'Guest',
  'createdAt': '2026-06-21T19:00:00.000Z',
  'updatedAt': '2026-06-21T19:00:00.000Z',
};

const _memberSession = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: 'friday-fellowship',
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
);
