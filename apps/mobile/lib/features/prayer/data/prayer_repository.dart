import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/list_pages.dart';
import '../../../core/config/app_config.dart';
import '../../../core/identity/member_session_repository.dart';
import '../domain/prayer_feed.dart';
import '../domain/prayer_request.dart';
import 'dto/prayer_request_dto.dart';

final prayerRepositoryProvider = Provider<PrayerRepository>((ref) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return const MockPrayerRepository();
  }
  return ApiPrayerRepository(apiClient: ref.watch(apiClientProvider));
});

abstract class PrayerRepository {
  /// A page of the approved public requests, newest first.
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor});

  /// A page of the approved requests the member may read, newest first: the
  /// public ones, and those for members or for the member's group.
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  });

  /// Every request the member submitted, in any status.
  Future<List<PrayerRequest>> fetchOwnRequests(MemberSession session);

  /// Sends a prayer request. [clientRequestId] names the submission
  /// (`SubmissionId`): sent again, the backend answers with the request it
  /// already made.
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  });
}

class ApiPrayerRepository implements PrayerRepository {
  const ApiPrayerRepository({required this.apiClient});

  final ApiClient apiClient;

  /// The wall opens with this many requests and loads as many more at a time.
  static const feedPageSize = 20;

  @override
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor}) async {
    return _pageFromEnvelope(
      await apiClient.getJsonMap(
        listPagePath('/prayer-requests', limit: feedPageSize, cursor: cursor),
      ),
    );
  }

  @override
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  }) async {
    return _pageFromEnvelope(
      await apiClient.getJsonMapWithBearer(
        listPagePath(
          '/member/prayer-requests/shared',
          limit: feedPageSize,
          cursor: cursor,
        ),
        session.accessToken,
      ),
    );
  }

  @override
  Future<List<PrayerRequest>> fetchOwnRequests(MemberSession session) {
    return readEveryListPage(
      fetchPage: (cursor) {
        final path = listPagePath('/member/prayer-requests', cursor: cursor);
        return apiClient.getJsonMapWithBearer(path, session.accessToken);
      },
      readItems: readPrayerItems,
      idOf: (request) => request.id,
    );
  }

  @override
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  }) async {
    final payload = {
      'clientRequestId': clientRequestId,
      'title': title,
      'body': body,
      'visibility': prayerVisibilityWire.wireName(visibility),
      if (submitterName != null && submitterName.trim().isNotEmpty)
        'submitterName': submitterName.trim(),
    };
    final response = session == null
        ? await apiClient.postJsonMap('/prayer-requests', payload)
        : await apiClient.postJsonMapWithBearer(
            '/prayer-requests',
            payload,
            session.accessToken,
          );
    return readPrayerResponse(response);
  }
}

class MockPrayerRepository implements PrayerRepository {
  const MockPrayerRepository();

  static final List<PrayerRequest> _requests = [
    PrayerRequest(
      id: 'mock-prayer-care',
      title: 'Small group care',
      body: 'Please pray for a member recovering this week.',
      visibility: PrayerVisibility.members,
      groupId: null,
      status: PrayerStatus.approved,
      submitterName: 'Care Team',
      createdAt: DateTime(2026, 5, 9, 18),
      updatedAt: DateTime(2026, 5, 9, 18),
    ),
    PrayerRequest(
      id: 'mock-prayer-public',
      title: 'Sunday thanksgiving',
      body: 'Give thanks for answered prayer this week.',
      visibility: PrayerVisibility.public,
      groupId: null,
      status: PrayerStatus.approved,
      submitterName: 'Prayer Team',
      createdAt: DateTime(2026, 5, 10, 18),
      updatedAt: DateTime(2026, 5, 10, 18),
    ),
  ];

  @override
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor}) =>
      _approved((request) => request.visibility == PrayerVisibility.public);

  @override
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  }) => _approved((request) => request.visibility != PrayerVisibility.private);

  @override
  Future<List<PrayerRequest>> fetchOwnRequests(MemberSession session) async {
    await Future<void>.delayed(const Duration(milliseconds: 80));
    return const [];
  }

  Future<PrayerRequestPage> _approved(
    bool Function(PrayerRequest request) isShared,
  ) async {
    await Future<void>.delayed(const Duration(milliseconds: 80));
    return PrayerRequestPage(
      items: _requests
          .where(
            (request) =>
                request.status == PrayerStatus.approved && isShared(request),
          )
          .toList(growable: false),
      nextCursor: null,
    );
  }

  @override
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  }) async {
    await Future<void>.delayed(const Duration(milliseconds: 120));
    return PrayerRequest(
      id: DateTime.now().microsecondsSinceEpoch.toString(),
      title: title,
      body: body,
      visibility: visibility,
      groupId: null,
      status: PrayerStatus.pending,
      submitterName: submitterName ?? '',
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    );
  }
}

PrayerRequestPage _pageFromEnvelope(Map<String, Object?> response) {
  return PrayerRequestPage(
    items: readPrayerItems(response),
    nextCursor: nextListCursor(response),
  );
}
