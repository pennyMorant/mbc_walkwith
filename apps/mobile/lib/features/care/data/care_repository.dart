import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/list_pages.dart';
import '../../../core/config/app_config.dart';
import '../../../core/identity/member_session_repository.dart';
import '../domain/care_request.dart';
import 'dto/care_request_dto.dart';

final careRepositoryProvider = Provider<CareRepository>((ref) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return MockCareRepository();
  }
  return ApiCareRepository(apiClient: ref.watch(apiClientProvider));
});

abstract class CareRepository {
  /// Every care request the member submitted.
  Future<List<CareRequest>> fetchMine(MemberSession session);

  /// Sends the member's care request. [clientRequestId] names the
  /// submission (`SubmissionId`): sent again, the backend answers with the
  /// request it already made.
  Future<CareRequest> submitRequest({
    required MemberSession session,
    required String clientRequestId,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  });
}

class ApiCareRepository implements CareRepository {
  const ApiCareRepository({required this.apiClient});

  final ApiClient apiClient;

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) {
    return readEveryListPage(
      fetchPage: (cursor) {
        final path = listPagePath('/me/care-requests', cursor: cursor);
        return apiClient.getJsonMapWithBearer(path, session.accessToken);
      },
      readItems: readCareRequestItems,
      idOf: (request) => request.id,
    );
  }

  @override
  Future<CareRequest> submitRequest({
    required MemberSession session,
    required String clientRequestId,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) async {
    final response = await apiClient.postJsonMapWithBearer(
      '/me/care-requests',
      {
        'clientRequestId': clientRequestId,
        'title': title,
        'body': body,
        'privacyLevel': carePrivacyLevelWire.wireName(privacyLevel),
      },
      session.accessToken,
    );
    return readCareRequest(response);
  }
}

class MockCareRepository implements CareRepository {
  final List<CareRequest> _requests = [
    CareRequest(
      id: 'mock-care-request',
      userId: 'mock-member',
      memberDisplayName: 'Grace Member',
      memberEmail: 'grace@example.com',
      title: 'Pastoral check-in',
      body: 'I would appreciate a pastoral call this week.',
      status: CareRequestStatus.assigned,
      privacyLevel: CarePrivacyLevel.pastoralOnly,
      assigneeName: 'Pastor Lee',
      nextFollowUpAt: DateTime(2026, 7, 10, 18),
      createdAt: DateTime(2026, 6, 20, 9),
      updatedAt: DateTime(2026, 6, 21, 15),
    ),
  ];

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) async {
    await Future<void>.delayed(const Duration(milliseconds: 80));
    return List.unmodifiable(_requests);
  }

  @override
  Future<CareRequest> submitRequest({
    required MemberSession session,
    required String clientRequestId,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) async {
    await Future<void>.delayed(const Duration(milliseconds: 120));
    final request = CareRequest(
      id: DateTime.now().microsecondsSinceEpoch.toString(),
      userId: session.member.id,
      memberDisplayName: session.member.displayName,
      memberEmail: session.member.email,
      title: title,
      body: body,
      status: CareRequestStatus.submitted,
      privacyLevel: privacyLevel,
      assigneeName: '',
      nextFollowUpAt: null,
      createdAt: DateTime.now(),
      updatedAt: DateTime.now(),
    );
    _requests.insert(0, request);
    return request;
  }
}
