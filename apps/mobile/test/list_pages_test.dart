import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/list_pages.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/discipleship/data/discipleship_repository.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';

import 'life_test_fakes.dart';

/// Lists the App counts or filters whole are read to their last page.
void main() {
  test('a list is read to the end, keeping a repeated row once', () async {
    final asked = <String?>[];
    final items = await _read((cursor) {
      asked.add(cursor);
      return cursor == null ? _page(['a', 'b'], next: 'p2') : _page(['b', 'c']);
    });

    expect(items, ['a', 'b', 'c']);
    expect(asked, [null, 'p2']);
  });

  test('a cursor that was already read fails instead of looping', () async {
    await expectLater(
      _read((cursor) => _page(['a'], next: cursor == 'p1' ? 'p2' : 'p1')),
      throwsA(isA<FormatException>()),
    );
  });

  final lists = <String, Future<Object?> Function(ApiClient client)>{
    '/groups': (client) =>
        ApiGroupRepository(apiClient: client).getGroups(null),
    '/member/groups/group-1/materials': (client) =>
        ApiGroupRepository(apiClient: client)
            .getMaterialAssignments('group-1', lifeTestMember),
    '/courses': (client) =>
        ApiCourseRepository(apiClient: client).getCourses(null),
    '/me/care-requests': (client) =>
        ApiCareRepository(apiClient: client).fetchMine(lifeTestMember),
    '/me/discipleship': (client) =>
        ApiDiscipleshipRepository(apiClient: client)
            .listMyAssignments(lifeTestMember),
    '/me/serving-assignments': (client) =>
        ApiServingRepository(apiClient: client).getAssignments(lifeTestMember),
    '/me/serving-availability': (client) =>
        ApiServingRepository(apiClient: client).getAvailability(lifeTestMember),
    '/me/serving-check-ins': (client) =>
        ApiServingRepository(apiClient: client).getCheckIns(lifeTestMember),
  };
  for (final MapEntry(key: path, value: read) in lists.entries) {
    test('$path follows nextCursor', () async {
      final asked = <String>[];
      final dio = Dio(BaseOptions(baseUrl: 'https://api.example.com'));
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            asked.add(options.path);
            handler.resolve(
              Response<Object?>(
                requestOptions: options,
                statusCode: 200,
                data: _page([], next: asked.length == 1 ? 'p2' : null),
              ),
            );
          },
        ),
      );

      await read(ApiClient(config: _config, dio: dio));

      expect(asked, ['$path?limit=100', '$path?limit=100&cursor=p2']);
    });
  }
}

Future<List<String>> _read(Map<String, Object?> Function(String?) page) =>
    readEveryListPage(
      fetchPage: (cursor) async => page(cursor),
      readItems: (response) =>
          ((response['data']! as Map)['items']! as List).cast<String>(),
      idOf: (item) => item,
    );

Map<String, Object?> _page(List<String> items, {String? next}) => {
  'data': {'items': List<Object?>.of(items), 'nextCursor': next},
  'meta': <String, Object?>{},
};

const _config = AppConfig(
  apiBaseUrl: 'https://api.example.com',
  useMockRemoteData: false,
);
