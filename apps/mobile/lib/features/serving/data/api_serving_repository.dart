import '../../../core/api/api_client.dart';
import '../../../core/api/list_pages.dart';
import '../../../core/identity/member_session_repository.dart';
import '../domain/serving_assignment.dart';
import '../domain/serving_availability.dart';
import '../domain/serving_check_in.dart';
import 'dto/serving_assignment_dto.dart';
import 'dto/serving_availability_dto.dart';
import 'dto/serving_check_in_dto.dart';
import 'dto/serving_json_reader.dart';
import 'serving_repository_contract.dart';

class ApiServingRepository implements ServingRepository {
  const ApiServingRepository({required this.apiClient});

  final ApiClient apiClient;

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) {
    return readEveryListPage(
      fetchPage: (cursor) {
        final path = listPagePath('/me/serving-assignments', cursor: cursor);
        return apiClient.getJsonMapWithBearer(path, session.accessToken);
      },
      readItems: (response) => [
        for (final item in readServingItems(response))
          ServingAssignmentDto.fromJson(item).toDomain(),
      ],
      idOf: (record) => record.id,
    );
  }

  @override
  Future<List<ServingAvailability>> getAvailability(MemberSession session) {
    return readEveryListPage(
      fetchPage: (cursor) {
        final path = listPagePath('/me/serving-availability', cursor: cursor);
        return apiClient.getJsonMapWithBearer(path, session.accessToken);
      },
      readItems: (response) => [
        for (final item in readServingItems(response))
          ServingAvailabilityDto.fromJson(item).toDomain(),
      ],
      idOf: (record) => record.id,
    );
  }

  @override
  Future<List<ServingCheckIn>> getCheckIns(MemberSession session) {
    return readEveryListPage(
      fetchPage: (cursor) {
        final path = listPagePath('/me/serving-check-ins', cursor: cursor);
        return apiClient.getJsonMapWithBearer(path, session.accessToken);
      },
      readItems: (response) => [
        for (final item in readServingItems(response))
          ServingCheckInDto.fromJson(item).toDomain(),
      ],
      idOf: (record) => record.id,
    );
  }

  @override
  Future<ServingAssignment> confirm(
    String assignmentId,
    MemberSession session,
  ) async {
    final response = await apiClient.postJsonMapWithBearer(
      '/serving-assignments/${Uri.encodeComponent(assignmentId)}/confirm',
      const {},
      session.accessToken,
    );
    return ServingAssignmentDto.fromJson(readServingData(response)).toDomain();
  }

  @override
  Future<ServingAssignment> requestLeave(
    String assignmentId,
    MemberSession session,
  ) async {
    final response = await apiClient.postJsonMapWithBearer(
      '/serving-assignments/${Uri.encodeComponent(assignmentId)}/leave-request',
      const {},
      session.accessToken,
    );
    return ServingAssignmentDto.fromJson(readServingData(response)).toDomain();
  }

  @override
  Future<ServingAvailability> createAvailability(
    ServingAvailabilityDraft draft,
    MemberSession session, {
    required String clientRequestId,
  }) async {
    final response = await apiClient.postJsonMapWithBearer(
      '/me/serving-availability',
      {
        'clientRequestId': clientRequestId,
        'startsAt': draft.startsAt.toUtc().toIso8601String(),
        'endsAt': draft.endsAt.toUtc().toIso8601String(),
        'status': servingAvailabilityStatusWire.wireName(draft.status),
        'note': draft.note.trim(),
      },
      session.accessToken,
    );
    return ServingAvailabilityDto.fromJson(readServingData(response))
        .toDomain();
  }

  @override
  Future<ServingCheckIn> checkIn(
    String assignmentId,
    MemberSession session, {
    String note = '',
  }) async {
    final response = await apiClient.postJsonMapWithBearer(
      '/serving-assignments/${Uri.encodeComponent(assignmentId)}/check-in',
      {
        'status': servingCheckInStatusWire.wireName(
          ServingCheckInStatus.checkedIn,
        ),
        'note': note.trim(),
      },
      session.accessToken,
    );
    return ServingCheckInDto.fromJson(readServingData(response)).toDomain();
  }
}
