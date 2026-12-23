import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/features/life/data/remote/api_life_remote_data_source.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';

/// The App reports a check-in as done only when the backend's response
/// shows it: the returned post's registration summary is the member's
/// checked-in registration and, for a QR scan, the returned registration is
/// that post's and checked in.
void main() {
  group('QR check-in', () {
    test('a response showing the member checked in is the checked-in '
        'post', () async {
      final dio = _CheckInDio({
        'post': _post(status: 'checked_in'),
        'registration': _registration(status: 'checked_in'),
      });

      final post = await _dataSource(dio)
          .checkInEventRegistrationWithCode('MBC-QR-1', 'member-token');

      expect(dio.paths, ['/member/life/check-in-code']);
      expect(dio.bodies.single, {'code': 'MBC-QR-1'});
      expect(post.id, 'event-1');
      expect(
        post.toDomain().registrationSummary?.myRegistrationStatus,
        EventRegistrationStatus.checkedIn,
      );
    });

    final notCheckedIn = {
      'the post still shows the registration confirmed': {
        'post': _post(status: 'confirmed'),
        'registration': _registration(status: 'checked_in'),
      },
      'the registration is still confirmed': {
        'post': _post(status: 'checked_in'),
        'registration': _registration(status: 'confirmed'),
      },
      'the registration is another event\'s': {
        'post': _post(status: 'checked_in'),
        'registration': _registration(
          status: 'checked_in',
          lifePostId: 'event-2',
        ),
      },
      'the registration is missing': {'post': _post(status: 'checked_in')},
    };
    for (final MapEntry(key: name, value: response) in notCheckedIn.entries) {
      test('is not reported as done when $name', () {
        expect(
          _dataSource(_CheckInDio(response))
              .checkInEventRegistrationWithCode('MBC-QR-1', 'member-token'),
          throwsFormatException,
        );
      });
    }
  });

  group('self check-in', () {
    test('a response showing the member checked in is the checked-in '
        'post', () async {
      final dio = _CheckInDio(_post(status: 'checked_in'));

      final post = await _dataSource(dio)
          .checkInEventRegistration('event/1', 'member-token');

      expect(dio.paths, ['/member/life/posts/event%2F1/registration/check-in']);
      expect(post.id, 'event-1');
    });

    test('is not reported as done when the post still shows the registration '
        'confirmed', () {
      expect(
        _dataSource(_CheckInDio(_post(status: 'confirmed')))
            .checkInEventRegistration('event-1', 'member-token'),
        throwsFormatException,
      );
    });
  });
}

ApiLifeRemoteDataSource _dataSource(_CheckInDio dio) => ApiLifeRemoteDataSource(
  apiClient: ApiClient(config: _config, dio: dio.instance),
);

Map<String, Object?> _registration({
  required String status,
  String lifePostId = 'event-1',
}) {
  final checkedIn = status == 'checked_in';
  return {
    'id': 'registration-1',
    'lifePostId': lifePostId,
    'userId': 'member-1',
    'attendeeName': 'Member',
    'attendeeEmail': null,
    'partySize': 2,
    'status': status,
    'note': '',
    'checkedInAt': checkedIn ? '2026-12-23T18:00:00.000Z' : null,
    'checkInMethod': checkedIn ? 'onsite_qr' : null,
    'checkedInByAdminUserId': null,
    'createdAt': '2026-12-20T18:00:00.000Z',
    'updatedAt': '2026-12-23T18:00:00.000Z',
  };
}

Map<String, Object?> _post({required String status}) {
  final checkedIn = status == 'checked_in';
  return {
    'id': 'event-1',
    'type': 'fellowship',
    'title': 'Christmas dinner',
    'body': 'Dinner and carols.',
    'meta': 'Wednesday 6 PM',
    'iconName': 'groups',
    'startsAt': null,
    'endsAt': null,
    'visibility': 'public',
    'status': 'published',
    'imageUrl': null,
    'sort': 0,
    'ctaLabel': null,
    'ctaUrl': null,
    'registrationEnabled': true,
    'registrationCapacity': null,
    'registrationDeadline': null,
    'registrationAllowCancellation': true,
    'registrationMaxPartySize': 4,
    'registrationSummary': {
      'enabled': true,
      'capacity': null,
      'registeredCount': 2,
      'remainingCount': null,
      'myRegistrationStatus': status,
      'myPartySize': 2,
      'myNote': null,
      'myCheckedInAt': checkedIn ? '2026-12-23T18:00:00.000Z' : null,
      'myCheckInMethod': checkedIn ? 'onsite_qr' : null,
    },
    'updatedAt': '2026-12-23T18:00:00.000Z',
  };
}

class _CheckInDio {
  _CheckInDio(Object? responseData) {
    instance.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          paths.add(options.path);
          bodies.add(options.data);
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: {'data': responseData, 'meta': <String, Object?>{}},
            ),
          );
        },
      ),
    );
  }

  final Dio instance = Dio(BaseOptions(baseUrl: _config.apiBaseUrl));
  final List<String> paths = [];
  final List<Object?> bodies = [];
}

const _config = AppConfig(
  apiBaseUrl: 'https://api.test/v1',
  useMockRemoteData: false,
);
