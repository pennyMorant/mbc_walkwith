import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';

import 'wire_enum_checks.dart';

/// The error body's category and source layer are closed contract values
/// (`apiErrorSchema`, `packages/api_contracts/src/envelope.ts`), but a value
/// the App does not know must still give the screen an [ApiError].
void main() {
  test('reads every category of the contract and the App\'s own', () {
    expectWireContract(apiErrorCategoryWire, const {
      'validation_error': ApiErrorCategory.validationError,
      'authentication_required': ApiErrorCategory.authenticationRequired,
      'permission_denied': ApiErrorCategory.permissionDenied,
      'not_found': ApiErrorCategory.notFound,
      'state_conflict': ApiErrorCategory.stateConflict,
      'rate_limited': ApiErrorCategory.rateLimited,
      'external_dependency_failed': ApiErrorCategory.externalDependencyFailed,
      'configuration_missing': ApiErrorCategory.configurationMissing,
      'internal_error': ApiErrorCategory.internalError,
      'request_failed': ApiErrorCategory.requestFailed,
      'provider_disabled': ApiErrorCategory.providerDisabled,
      'provider_misconfigured': ApiErrorCategory.providerMisconfigured,
      'provider_request_failed': ApiErrorCategory.providerRequestFailed,
      'provider_timeout': ApiErrorCategory.providerTimeout,
      'provider_network_failed': ApiErrorCategory.providerNetworkFailed,
      'provider_response_invalid': ApiErrorCategory.providerResponseInvalid,
      'ai_budget': ApiErrorCategory.aiBudget,
      'network': ApiErrorCategory.network,
      'unknown': ApiErrorCategory.unknown,
    });
  });

  test('reads every source layer of the contract', () {
    expectWireContract(apiErrorSourceLayerWire, const {
      'surface': ApiErrorSourceLayer.surface,
      'feature': ApiErrorSourceLayer.feature,
      'domain': ApiErrorSourceLayer.domain,
      'capability': ApiErrorSourceLayer.capability,
      'repository': ApiErrorSourceLayer.repository,
      'external': ApiErrorSourceLayer.external,
      'unknown': ApiErrorSourceLayer.unknown,
    });
  });

  test('an error body with values the App does not know is still an '
      'ApiError, decided on its status', () {
    final error = _backendError(409, {
      'code': 'newer_refusal',
      'category': 'quota_exceeded',
      'sourceLayer': 'edge',
      'message': 'Try later.',
    });

    expect(error.code, 'newer_refusal');
    expect(error.category, ApiErrorCategory.unknown);
    expect(error.sourceLayer, ApiErrorSourceLayer.unknown);
    expect(error.isStateConflict, isTrue);
    expect(error.isNotFound, isFalse);
    expect(error.isCapabilityFailure, isFalse);
    expect(error.userMessage, 'Try later.');
  });

  test('an error body without a category or source layer has neither', () {
    final error = _backendError(404, {
      'code': 'life_post_not_found',
      'message': 'Post not found.',
    });

    expect(error.category, isNull);
    expect(error.sourceLayer, isNull);
    expect(error.isNotFound, isTrue);
  });

  test('the backend\'s category decides the helpers, not only the status', () {
    final error = _backendError(400, {
      'code': 'event_not_open',
      'category': 'state_conflict',
      'sourceLayer': 'capability',
      'message': 'Registration is closed.',
    });

    expect(error.category, ApiErrorCategory.stateConflict);
    expect(error.isStateConflict, isTrue);
    expect(error.isCapabilityFailure, isTrue);
  });
}

ApiError _backendError(int statusCode, Map<String, Object?> body) {
  final request = RequestOptions(path: '/v1/life/events/event-1');
  return apiErrorFromDioException(
    DioException.badResponse(
      statusCode: statusCode,
      requestOptions: request,
      response: Response<Object?>(
        requestOptions: request,
        statusCode: statusCode,
        data: {'error': body, 'requestId': 'req-1'},
      ),
    ),
  );
}
