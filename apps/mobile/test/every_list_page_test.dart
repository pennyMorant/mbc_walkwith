import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/bible/data/bible_notes_repository.dart';
import 'package:mbc_walkwith/features/bible/data/bible_people_repository.dart';
import 'package:mbc_walkwith/features/bible/data/bible_places_repository.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/life/data/remote/api_life_remote_data_source.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';

const _at = '2031-03-02T10:00:00.000Z';

// Each list was read once, so a row past the first page never showed.
void main() {
  test('a guest reads every shared note of a verse', () async {
    final backend = _PagedBackend((_, id) => _note(id));
    final notes = await ApiBibleNotesRepository(apiClient: backend.client)
        .listByVerse(
          'rom.8.28',
          identity: const BibleNotesIdentity(externalUserId: 'ext-synthetic'),
        );

    expect(notes.map((note) => note.id), ['a', 'b', 'c']);
    backend.expectEachRequest('/bible/verse-notes', {'verseId': 'rom.8.28'});
  });

  test('every published reading plan is offered', () async {
    final backend = _PagedBackend((_, id) => _plan(id));
    final plans = await ApiReadingPlanRepository(apiClient: backend.client)
        .listPublishedPlans(
          const ReadingPlanIdentity(externalUserId: 'ext-synthetic'),
        );

    expect(plans.map((plan) => plan.id), ['a', 'b', 'c']);
    backend.expectEachRequest('/reading-plans', {'status': 'published'});
  });

  test('a period of Life posts is read whole, a bounded list once', () async {
    final backend = _PagedBackend((_, id) => _lifePost(id));
    final life = ApiLifeRemoteDataSource(apiClient: backend.client);
    final from = DateTime.utc(2031, 3);
    final all = await life.fetchLifePosts(
      accessToken: 'member-token',
      request: LifePostListRequest(limit: 100, loadAll: true, from: from),
    );
    expect(all.map((post) => post.id), ['a', 'b', 'c']);
    backend.expectEachRequest('/member/life/posts', {
      'from': from.toIso8601String(),
    });

    backend.requests.clear();
    final bounded = await life.fetchLifePosts();
    expect(bounded.map((post) => post.id), ['a', 'b']);
    expect(backend.requests.single.path, '/life/posts');
  });

  test('every Bible person and place is read', () async {
    final backend = _PagedBackend(_knowledge);
    final people = await RemoteFirstBiblePeopleRepository(
      apiClient: backend.client,
      assetRepository: AssetBiblePeopleRepository(),
    ).getPeople('web');
    expect(people.map((person) => person.id), ['a', 'b', 'c']);
    backend.expectEachRequest('/bible-knowledge', {'type': 'person'});

    backend.requests.clear();
    final places = await RemoteFirstBiblePlacesRepository(
      apiClient: backend.client,
      assetRepository: AssetBiblePlacesRepository(),
    ).getPlaces('web');
    expect(places.map((place) => place.id), ['a', 'b', 'c']);
    backend.expectEachRequest('/bible-knowledge', {'type': 'place'});
  });

  test('a member sees every gift of the year and every statement', () async {
    final backend = _PagedBackend(_giving);
    final overview = await ApiGivingRepository(apiClient: backend.client)
        .fetchMemberOverview(_session);

    expect(overview.transactions.map((gift) => gift.id), ['a', 'b', 'c']);
    expect(overview.statements.map((statement) => statement.id), [
      'a',
      'b',
      'c',
    ]);
    // The backend's totals, never a sum of what was loaded.
    expect(overview.summary.totalAmountCents, 990000);
    expect(overview.summary.transactionCount, 99);
    expect(
      backend.requests.where((uri) => uri.path.endsWith('transactions')),
      everyElement(
        predicate<Uri>(
          (uri) => uri.queryParameters['year'] == '${DateTime.now().year}',
        ),
      ),
    );
  });

  test('a failed page fails the list with the API error', () async {
    final backend = _PagedBackend(_giving, failSecondPage: true);
    await expectLater(
      ApiGivingRepository(apiClient: backend.client)
          .fetchMemberOverview(_session),
      throwsA(isA<ApiError>()),
    );
  });

  test('a cursor that leads back is refused', () async {
    final backend = _PagedBackend((_, id) => _plan(id), endless: true);
    await expectLater(
      ApiReadingPlanRepository(apiClient: backend.client).listPublishedPlans(
        const ReadingPlanIdentity(externalUserId: 'ext-synthetic'),
      ),
      throwsA(isA<FormatException>()),
    );
    expect(backend.requests, hasLength(2));
  });
}

/// Two pages of any list: rows a and b, then b again (it moved while the
/// list was read) and c.
class _PagedBackend {
  _PagedBackend(
    this.item, {
    this.failSecondPage = false,
    this.endless = false,
  }) {
    final dio = Dio(BaseOptions(baseUrl: _config.apiBaseUrl));
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          final uri = Uri.parse(options.path);
          requests.add(uri);
          final second = uri.queryParameters['cursor'] == _cursor;
          if (second && failSecondPage) {
            handler.reject(
              DioException.connectionError(
                requestOptions: options,
                reason: 'synthetic',
              ),
            );
            return;
          }
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: {
                'data': {
                  'items': [
                    for (final id in second ? ['b', 'c'] : ['a', 'b'])
                      item(uri, id),
                  ],
                  'nextCursor': second && !endless ? null : _cursor,
                  'summary': {
                    'year': DateTime.now().year,
                    'totalAmountCents': 990000,
                    'transactionCount': 99,
                    'currency': 'USD',
                    'byCategory': <Object?>[],
                  },
                },
              },
            ),
          );
        },
      ),
    );
    client = ApiClient(config: _config, dio: dio);
  }

  // Characters a query string must encode.
  static const _cursor = 'Ruth%20%26~a+b';

  final Map<String, Object?> Function(Uri uri, String id) item;
  final bool failSecondPage;
  final bool endless;
  final requests = <Uri>[];
  late final ApiClient client;

  void expectEachRequest(String path, Map<String, String> filters) {
    expect(requests, hasLength(2));
    for (final uri in requests) {
      expect(uri.path, path);
      expect(uri.queryParameters, containsPair('limit', '100'));
      for (final MapEntry(:key, :value) in filters.entries) {
        expect(uri.queryParameters, containsPair(key, value));
      }
    }
    expect(requests.map((uri) => uri.queryParameters['cursor']), [
      null,
      _cursor,
    ]);
  }
}

Map<String, Object?> _note(String id) => {
  'id': id,
  'verseId': 'rom.8.28',
  'bookId': 'rom',
  'chapter': 8,
  'verse': 28,
  'content': 'Synthetic note',
  'authorType': 'external',
  'authorDisplayName': 'Synthetic Reader',
  'isMine': false,
  'createdAt': _at,
  'updatedAt': _at,
};

Map<String, Object?> _lifePost(String id) => {
  'id': id,
  'type': 'fellowship',
  'title': 'Synthetic post',
  'body': '',
  'meta': '',
  'iconName': 'groups',
  'visibility': 'public',
  'status': 'published',
  'sort': 0,
  'registrationEnabled': false,
  'registrationAllowCancellation': true,
  'registrationMaxPartySize': 1,
  'registrationSummary': {'enabled': false, 'registeredCount': 0},
  'updatedAt': _at,
};

Map<String, Object?> _plan(String id) => {
  'id': id,
  'title': 'Synthetic plan',
  'description': '',
  'status': 'published',
  'visibility': 'public',
  'locale': 'en',
  'durationDays': 7,
  'createdAt': _at,
  'updatedAt': _at,
};

Map<String, Object?> _knowledge(Uri uri, String id) => {
  'id': id,
  'type': uri.queryParameters['type'],
  'locale': 'en',
  'translationId': 'web',
  'name': 'Synthetic $id',
  'category': 'Synthetic',
  'summary': '',
  'description': '',
  'sections': <Object?>[],
  'aliases': <Object?>[],
  'verseAliases': <String, Object?>{},
  'status': 'published',
};

Map<String, Object?> _giving(Uri uri, String id) =>
    uri.path.endsWith('statements') ? _statement(id) : _gift(id);

Map<String, Object?> _gift(String id) => {
  'id': id,
  'amountCents': 1000,
  'currency': 'USD',
  'category': 'offering',
  'status': 'succeeded',
  'givenAt': _at,
};

Map<String, Object?> _statement(String id) => {
  'id': id,
  'taxYear': 2030,
  'totalAmountCents': 1000,
  'currency': 'USD',
  'status': 'ready',
  'downloadAvailable': true,
  'generatedAt': _at,
};

const _session = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Synthetic Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
);
