import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/life/data/dto/life_post_dto.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/data/local/life_local_data_source.dart';
import 'package:mbc_walkwith/features/life/data/remote/life_remote_data_source.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';

import 'life_test_fakes.dart';
import 'test_database.dart';

/// The member's latest registration stays available offline: a response to
/// a request sent before the registration answered never replaces it.
void main() {
  late _Remote remote;
  late CachedLifeRepository repository;

  setUp(() {
    final database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    remote = _Remote();
    repository = CachedLifeRepository(
      remoteDataSource: remote,
      localDataSource: LifeLocalDataSource(database: database),
      errorReporter: LocalAppErrorReporter(logToConsole: false),
    );
  });

  Future<bool?> registeredOffline() async {
    remote.offline = true;
    final post = await repository.getLifePostById(
      'event-1',
      session: lifeTestMember,
    );
    return post?.registrationSummary?.isRegistered;
  }

  final staleRequests = <String, Future<void> Function(CachedLifeRepository)>{
    'detail read': (repository) =>
        repository.getLifePostById('event-1', session: lifeTestMember),
    'list read': (repository) =>
        repository.getLifePosts(session: lifeTestMember),
    'read receipt': (repository) =>
        repository.markLifePostRead('event-1', lifeTestMember),
  };
  for (final MapEntry(key: name, value: send) in staleRequests.entries) {
    test('a $name sent before a registration and answered after it keeps '
        'the registration', () async {
      final answer = remote.holdAnswers = Completer();
      final staleRequest = send(repository);

      await repository.registerForEvent(
        'event-1',
        lifeTestMember,
        partySize: 1,
      );
      answer.complete();
      await staleRequest;

      expect(await registeredOffline(), isTrue);
    });
  }

  test('a read sent after a registration answered replaces it', () async {
    await repository.registerForEvent('event-1', lifeTestMember, partySize: 1);
    // Cancelled on another device.
    remote.serverPost = _event(registered: false);
    await repository.getLifePostById('event-1', session: lifeTestMember);

    expect(await registeredOffline(), isFalse);
  });
}

LifePostDto _event({required bool registered}) => LifePostDto(
  id: 'event-1',
  type: LifePostType.event,
  title: 'Picnic',
  body: '',
  meta: '',
  iconName: 'event',
  visibility: VisibilityLevel.members,
  registrationEnabled: true,
  registrationCapacity: 40,
  registrationSummary: EventRegistrationSummaryDto(
    enabled: true,
    capacity: 40,
    registeredCount: registered ? 1 : 0,
    remainingCount: registered ? 39 : 40,
    myRegistrationStatus: registered ? EventRegistrationStatus.confirmed : null,
    myPartySize: registered ? 1 : null,
  ),
);

/// A backend holding one event. Each request is answered with the event as
/// it was when the request was sent, after [holdAnswers] completes.
class _Remote extends LifeRemoteDataSource {
  LifePostDto serverPost = _event(registered: false);
  Completer<void>? holdAnswers;
  bool offline = false;

  Future<T> _answer<T>(T answer) async {
    if (offline) {
      throw const ApiError(message: 'Network request failed');
    }
    await holdAnswers?.future;
    return answer;
  }

  @override
  Future<List<LifePostDto>> fetchLifePosts({
    String? accessToken,
    LifePostListRequest request = const LifePostListRequest(),
  }) => _answer([serverPost]);

  @override
  Future<LifePostDto?> fetchLifePostById(
    String postId, {
    String? accessToken,
  }) => _answer(serverPost);

  @override
  Future<LifePostDto?> fetchLatestBulletin({
    String? accessToken,
    required LifePostListRequest request,
  }) => _answer(null);

  @override
  Future<LifePostDto> markLifePostRead(String postId, String accessToken) =>
      _answer(serverPost);

  @override
  Future<LifePostDto> registerForEvent(
    String postId,
    String accessToken, {
    required int partySize,
    String? note,
  }) async => serverPost = _event(registered: true);

  @override
  Future<LifePostDto> updateEventRegistration(
    String postId,
    String accessToken, {
    required int partySize,
    String? note,
  }) => throw UnimplementedError();

  @override
  Future<LifePostDto> cancelEventRegistration(
    String postId,
    String accessToken,
  ) => throw UnimplementedError();

  @override
  Future<LifePostDto> checkInEventRegistration(
    String postId,
    String accessToken,
  ) => throw UnimplementedError();

  @override
  Future<LifePostDto> checkInEventRegistrationWithCode(
    String code,
    String accessToken,
  ) => throw UnimplementedError();
}
