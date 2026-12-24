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
  final String? category;
  final String? sourceLayer;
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

  bool get _statusIsBackend => code != unexpectedResponseCode;

  bool _hasStatus(int status) => _statusIsBackend && statusCode == status;

  bool get isNotFound =>
      code != routeNotFoundCode && (category == 'not_found' || _hasStatus(404));

  bool get isAuthenticationRequired =>
      category == 'authentication_required' || _hasStatus(401);

  bool get isPermissionDenied =>
      category == 'permission_denied' || _hasStatus(403);

  bool get isValidationFailure =>
      category == 'validation_error' || _hasStatus(400);

  bool get isStateConflict => category == 'state_conflict' || _hasStatus(409);

  bool get isConfigurationMissing => category == 'configuration_missing';

  bool get isCapabilityFailure =>
      sourceLayer == 'capability' || category == 'external_dependency_failed';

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
