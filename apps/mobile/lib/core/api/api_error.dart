import 'wire_enum.dart';

class ApiError implements Exception {
  const ApiError({
    required this.message,
    this.statusCode,
    this.requestId,
    this.code,
    this.category,
    this.sourceLayer,
    this.recoverable,
    this.retryable,
    this.evidence = const {},
    this.nextAction,
    this.details = const {},
  });

  final String message;
  final int? statusCode;
  final String? requestId;
  final String? code;

  /// The backend's recovery category; for a failure without the backend's
  /// error body, the App's own [ApiErrorCategory.network] or
  /// [ApiErrorCategory.requestFailed]. Null when the backend's error body
  /// has none.
  final ApiErrorCategory? category;
  final ApiErrorSourceLayer? sourceLayer;
  final bool? recoverable;
  final bool? retryable;
  final Map<String, Object?> evidence;
  final String? nextAction;
  final Map<String, Object?> details;

  /// The backend's message for the member, or null when there is none to
  /// show. Only the backend's error body carries one, always with a [code].
  /// Without it (no connection, a timeout, a proxy or gateway page) the
  /// message is the HTTP client's or the web server's developer text. A
  /// backend 5xx always says `Internal server error.`, which tells the member
  /// nothing, and the [developerTextCodes] carry the backend's own developer
  /// text. In each of these cases screens show their own localized copy.
  String? get userMessage {
    final value = code;
    final status = statusCode;
    if (value == null ||
        value == networkRequestFailedCode ||
        value == unexpectedResponseCode ||
        developerTextCodes.contains(value) ||
        (status != null && status >= 500) ||
        message.trim().isEmpty) {
      return null;
    }
    return message;
  }

  /// Codes whose backend message is developer text, not written for members:
  /// the request schema's refusal (`validation_failed`, "Request validation
  /// failed."), a path with no route (`route_not_found`, "Endpoint not
  /// found.") and the generic codes the error handler gives a failure that is
  /// not one of the backend's own errors, with the web framework's text or,
  /// for `internal_error`, the masked 5xx text. These are exactly
  /// `genericApiErrorCodes` in `packages/api_contracts/src/envelope.ts`, which
  /// the backend sends from; `bun run check:mobile-error-codes` compares the
  /// two. Feature codes keep their messages.
  static const developerTextCodes = {
    validationFailedCode,
    routeNotFoundCode,
    'bad_request',
    'auth_required',
    'forbidden',
    'not_found',
    'request_failed',
    'internal_error',
  };

  /// The [code] of a request that got no answer.
  static const networkRequestFailedCode = 'network_request_failed';

  /// The [code] of an answer without the backend's error body. Its
  /// [statusCode] came from a proxy, gateway or captive portal, so the
  /// helpers below never read it as the backend's decision: a 404 page is
  /// not a missing resource, a 401 or 403 page does not end the session.
  static const unexpectedResponseCode = 'unexpected_response';

  /// The [code] the backend gives a path it has no route for, for example an
  /// App newer than the backend it reached during a deploy. It is not a
  /// missing resource, so [isNotFound] is false.
  static const routeNotFoundCode = 'route_not_found';

  /// The [code] the backend gives a request its request schema refused
  /// (`parseRequest`, `backend/src/shared/http/request_validation.ts`). The
  /// App checks its forms first, so this means the App and the contract
  /// disagree; its message is developer text.
  static const validationFailedCode = 'validation_failed';

  /// Whether the backend's request schema refused the request
  /// ([validationFailedCode]).
  bool get isRequestSchemaRejection => code == validationFailedCode;

  /// The [code] the backend gives a write to a feature an admin turned off
  /// (`features.prayerEnabled`, `features.givingEnabled`): the App's public
  /// settings are older than the switch. Its message is not localized, so
  /// screens show their own copy.
  static const featureDisabledCode = 'feature_disabled';

  /// Whether the backend refused a write because its feature is turned off
  /// ([featureDisabledCode]).
  bool get isFeatureDisabled => code == featureDisabledCode;

  /// The [nextAction] of a refusal that means what the App shows is out of
  /// date (a registration filled up, a plan or serving assignment changed),
  /// so trying again cannot pass; reading it again shows why.
  static const refreshNextAction = 'refresh';

  /// Whether the backend asks the App to read the refused state again
  /// ([refreshNextAction]). The backend, not the App, decides which
  /// refusals those are.
  bool get asksToRefresh => nextAction == refreshNextAction;

  /// The [code] the backend gives a form submission sent with the
  /// `clientRequestId` of an earlier one that had other details
  /// (`SubmissionId`): the earlier one was received and is unchanged. Its
  /// message is not localized, so screens show their own copy.
  static const idempotencyConflictCode = 'idempotency_conflict';

  /// Whether the backend refused a submission as one already sent with
  /// other details ([idempotencyConflictCode]).
  bool get isSubmissionConflict => code == idempotencyConflictCode;

  bool get _statusIsBackend => code != unexpectedResponseCode;

  bool _hasStatus(int status) => _statusIsBackend && statusCode == status;

  bool get isNotFound =>
      code != routeNotFoundCode &&
      (category == ApiErrorCategory.notFound || _hasStatus(404));

  bool get isAuthenticationRequired =>
      category == ApiErrorCategory.authenticationRequired || _hasStatus(401);

  bool get isPermissionDenied =>
      category == ApiErrorCategory.permissionDenied || _hasStatus(403);

  bool get isValidationFailure =>
      category == ApiErrorCategory.validationError || _hasStatus(400);

  bool get isStateConflict =>
      category == ApiErrorCategory.stateConflict || _hasStatus(409);

  bool get isConfigurationMissing =>
      category == ApiErrorCategory.configurationMissing;

  bool get isCapabilityFailure =>
      sourceLayer == ApiErrorSourceLayer.capability ||
      category == ApiErrorCategory.externalDependencyFailed;

  bool hasCode(Iterable<String> codes) {
    final value = code;
    return value != null && codes.contains(value);
  }

  @override
  String toString() {
    final status = statusCode == null ? '' : ' ($statusCode)';
    final id = requestId == null ? '' : ' requestId=$requestId';
    final apiCode = code == null ? '' : ' code=$code';
    return 'ApiError$status$apiCode: $message$id';
  }
}

/// The recovery category of a failed request: `apiErrorCategories`
/// (`apiErrorCategorySchema`) in `packages/api_contracts/src/envelope.ts`,
/// plus the App's own [network] and [unknown]. `docs/core/error_model.md`
/// describes each.
enum ApiErrorCategory {
  validationError,
  authenticationRequired,
  permissionDenied,
  notFound,
  stateConflict,
  rateLimited,
  externalDependencyFailed,
  configurationMissing,
  internalError,
  requestFailed,
  providerDisabled,
  providerMisconfigured,
  providerRequestFailed,
  providerTimeout,
  providerNetworkFailed,
  providerResponseInvalid,
  aiBudget,

  /// Set by the App, never sent by the backend: a request that got no
  /// answer, or an answer without the backend's error body that may pass on
  /// a second try.
  network,

  /// A category the App does not know, from a backend newer than the App.
  /// No helper of [ApiError] matches it; they decide on the status code.
  unknown,
}

/// Where the backend's failure started: `apiErrorSchema`'s `sourceLayer` in
/// `packages/api_contracts/src/envelope.ts`. A layer the App does not know
/// reads as the contract's own [unknown].
enum ApiErrorSourceLayer {
  surface,
  feature,
  domain,
  capability,
  repository,
  external,
  unknown,
}

const apiErrorCategoryWire = WireEnum(
  ApiErrorCategory.values,
  _apiErrorCategoryWireName,
);

String _apiErrorCategoryWireName(ApiErrorCategory category) =>
    switch (category) {
      ApiErrorCategory.validationError => 'validation_error',
      ApiErrorCategory.authenticationRequired => 'authentication_required',
      ApiErrorCategory.permissionDenied => 'permission_denied',
      ApiErrorCategory.notFound => 'not_found',
      ApiErrorCategory.stateConflict => 'state_conflict',
      ApiErrorCategory.rateLimited => 'rate_limited',
      ApiErrorCategory.externalDependencyFailed => 'external_dependency_failed',
      ApiErrorCategory.configurationMissing => 'configuration_missing',
      ApiErrorCategory.internalError => 'internal_error',
      ApiErrorCategory.requestFailed => 'request_failed',
      ApiErrorCategory.providerDisabled => 'provider_disabled',
      ApiErrorCategory.providerMisconfigured => 'provider_misconfigured',
      ApiErrorCategory.providerRequestFailed => 'provider_request_failed',
      ApiErrorCategory.providerTimeout => 'provider_timeout',
      ApiErrorCategory.providerNetworkFailed => 'provider_network_failed',
      ApiErrorCategory.providerResponseInvalid => 'provider_response_invalid',
      ApiErrorCategory.aiBudget => 'ai_budget',
      ApiErrorCategory.network => 'network',
      ApiErrorCategory.unknown => 'unknown',
    };

const apiErrorSourceLayerWire = WireEnum(
  ApiErrorSourceLayer.values,
  _apiErrorSourceLayerWireName,
);

String _apiErrorSourceLayerWireName(ApiErrorSourceLayer layer) =>
    switch (layer) {
      ApiErrorSourceLayer.surface => 'surface',
      ApiErrorSourceLayer.feature => 'feature',
      ApiErrorSourceLayer.domain => 'domain',
      ApiErrorSourceLayer.capability => 'capability',
      ApiErrorSourceLayer.repository => 'repository',
      ApiErrorSourceLayer.external => 'external',
      ApiErrorSourceLayer.unknown => 'unknown',
    };

/// The category of a backend error body: null when it sends none, and
/// [ApiErrorCategory.unknown] for one the App does not know. Unlike a DTO
/// field, an unknown value must not fail: the error body is read from every
/// failed request, and the failure must still reach the screen.
ApiErrorCategory? apiErrorCategoryFromWire(String? value) => value == null
    ? null
    : apiErrorCategoryWire.tryParse(value) ?? ApiErrorCategory.unknown;

/// The source layer of a backend error body: null when it sends none, and
/// [ApiErrorSourceLayer.unknown] for one the App does not know, as
/// [apiErrorCategoryFromWire] reads the category.
ApiErrorSourceLayer? apiErrorSourceLayerFromWire(String? value) => value == null
    ? null
    : apiErrorSourceLayerWire.tryParse(value) ?? ApiErrorSourceLayer.unknown;
