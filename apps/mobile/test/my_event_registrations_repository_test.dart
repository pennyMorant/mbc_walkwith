import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/life/application/life_post_actions.dart';
import 'package:mbc_walkwith/features/life/application/my_event_registrations_provider.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/data/my_event_registrations_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// My event registrations come from the backend's list of the member's own
/// registrations (`GET /me/event-registrations`), never from filtering the
/// Life posts.
void main() {
  group('the API repository', () {
    test('reads every page in the backend\'s order as the member', () async {
      final api = _Api([
        _page(['event-2', 'event-1'], nextCursor: '2031-01-01T00:00:00.000Z~a'),
        _page(['event-3']),
      ]);

      final posts = await api.repository.getMyEventRegistrations(
        lifeTestMember,
      );

      expect(posts.map((post) => post.id), ['event-2', 'event-1', 'event-3']);
      expect(posts.first.registrationSummary?.isRegistered, isTrue);
      expect(api.requests.map((request) => request.uri.path), [
        '/v1/me/event-registrations',
        '/v1/me/event-registrations',
      ]);
      expect(api.requests.map((request) => request.uri.queryParameters), [
        {'limit': '100'},
        {'limit': '100', 'cursor': '2031-01-01T00:00:00.000Z~a'},
      ]);
      expect(
        api.requests.map((request) => request.headers['Authorization']),
        everyElement('Bearer member-token'),
      );
    });

    final contractFailures = <String, List<Map<String, Object?>>>{
      'an item without the member\'s active registration': [
        _page(['event-1'], status: 'cancelled'),
      ],
      'an item without a registration': [
        _page(['event-1'], status: null),
      ],
      'a next cursor that does not move on': [
        _page(['event-1'], nextCursor: 'same'),
        _page(['event-2'], nextCursor: 'same'),
      ],
      'data that is not an object': [
        {'data': <Object?>[]},
      ],
    };
    for (final MapEntry(key: name, value: pages) in contractFailures.entries) {
      test('fails on $name', () {
        expect(
          _Api(pages).repository.getMyEventRegistrations(lifeTestMember),
          throwsFormatException,
        );
      });
    }
  });

  group('Life actions', () {
    late _Registrations registrations;
    late _ActionLifeRepository life;
    late ProviderContainer container;

    setUp(() async {
      registrations = _Registrations();
      life = _ActionLifeRepository();
      container = ProviderContainer.test(
        overrides: [
          memberSessionOverride(lifeTestMember),
          lifeRepositoryProvider.overrideWithValue(life),
          myEventRegistrationsRepositoryProvider.overrideWithValue(
            registrations,
          ),
        ],
      );
      container.listen(myEventRegistrationsProvider, (_, _) {});
      await container.read(myEventRegistrationsProvider.future);
      expect(registrations.loads, 1);
    });

    Future<int> reloadsAfter(Future<void> Function() change) async {
      await change();
      await container.read(myEventRegistrationsProvider.future);
      return registrations.loads - 1;
    }

    test('a registration change reloads my registrations', () async {
      final actions = container.read(lifePostActionsProvider);
      expect(
        await reloadsAfter(
          () => actions.registerForEvent('event-1', partySize: 1),
        ),
        1,
      );
    });

    test('a refusal that asks for a refresh reloads them', () async {
      life.error = const ApiError(
        message: 'Event registration is full.',
        statusCode: 409,
        code: 'event_capacity_full',
        category: ApiErrorCategory.stateConflict,
        nextAction: 'refresh',
      );
      final actions = container.read(lifePostActionsProvider);
      expect(
        await reloadsAfter(
          () => expectLater(
            actions.registerForEvent('event-1', partySize: 1),
            throwsA(isA<ApiError>()),
          ),
        ),
        1,
      );
    });

    test('a change that got no answer leaves them as they are', () async {
      life.error = apiErrorFromDioException(
        DioException.connectionError(
          requestOptions: RequestOptions(path: '/v1/member/life/posts'),
          reason: 'Connection closed before full header was received',
        ),
      );
      final actions = container.read(lifePostActionsProvider);
      expect(
        await reloadsAfter(
          () => expectLater(
            actions.cancelEventRegistration('event-1'),
            throwsA(isA<ApiError>()),
          ),
        ),
        0,
      );
    });
  });
}

Map<String, Object?> _page(
  List<String> ids, {
  String? nextCursor,
  String? status = 'confirmed',
}) => {
  'data': {
    'items': [for (final id in ids) _post(id, status: status)],
    'nextCursor': nextCursor,
  },
  'meta': {
    'pagination': {'limit': 100, 'nextCursor': nextCursor},
  },
};

Map<String, Object?> _post(String id, {required String? status}) => {
  'id': id,
  'type': 'event',
  'title': 'Event $id',
  'body': 'Bring a friend.',
  'meta': '',
  'iconName': 'event',
  'startsAt': '2031-01-01T18:00:00.000Z',
  'endsAt': null,
  'visibility': 'members',
  'status': 'published',
  'imageUrl': null,
  'sort': 0,
  'ctaLabel': null,
  'ctaUrl': null,
  'registrationEnabled': true,
  'registrationCapacity': 40,
  'registrationDeadline': null,
  'registrationAllowCancellation': true,
  'registrationMaxPartySize': 4,
  'registrationSummary': {
    'enabled': true,
    'capacity': 40,
    'registeredCount': status == 'confirmed' ? 1 : 0,
    'remainingCount': status == 'confirmed' ? 39 : 40,
    'myRegistrationStatus': status,
    'myPartySize': status == null ? null : 1,
    'myNote': null,
    'myCheckedInAt': null,
    'myCheckInMethod': null,
  },
  'updatedAt': '2030-12-01T18:00:00.000Z',
  'isRead': true,
  'readAt': '2030-12-02T18:00:00.000Z',
};

/// The backend: answers each request with the next of [pages].
class _Api {
  _Api(List<Map<String, Object?>> pages) {
    var next = 0;
    final dio = Dio(BaseOptions(baseUrl: _config.apiBaseUrl));
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          requests.add(options);
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: pages[next++],
            ),
          );
        },
      ),
    );
    repository = ApiMyEventRegistrationsRepository(
      apiClient: ApiClient(config: _config, dio: dio),
    );
  }

  final requests = <RequestOptions>[];
  late final ApiMyEventRegistrationsRepository repository;
}

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
);

class _Registrations extends MyEventRegistrationsRepository {
  int loads = 0;

  @override
  Future<List<LifePost>> getMyEventRegistrations(MemberSession session) async {
    loads += 1;
    return [lifeEventPost(myStatus: EventRegistrationStatus.confirmed)];
  }
}

/// Life writes succeed with the registered post unless [error] is set.
class _ActionLifeRepository extends FakeLifeRepository {
  Object? error;

  Future<LifePost> _answer() async {
    final failure = error;
    if (failure != null) throw failure;
    return lifeEventPost(myStatus: EventRegistrationStatus.confirmed);
  }

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) => _answer();

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) => _answer();
}
