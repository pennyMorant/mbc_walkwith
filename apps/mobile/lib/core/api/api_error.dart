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
  /// Without it (no connection, a timeout, a proxy page, a framework 404)
  /// the message is the HTTP client's or the web server's developer text,
  /// and screens show their own localized copy.
  String? get userMessage {
    final value = code;
    if (value == null ||
        value == networkRequestFailedCode ||
        value == unexpectedResponseCode ||
        message.trim().isEmpty) {
      return null;
    }
    return message;
  }

  /// The [code] of a request that got no answer.
  static const networkRequestFailedCode = 'network_request_failed';

  /// The [code] of an answer without the backend's error body.
  static const unexpectedResponseCode = 'unexpected_response';

  bool get isNotFound => category == 'not_found' || statusCode == 404;

  bool get isAuthenticationRequired =>
      category == 'authentication_required' || statusCode == 401;

  bool get isPermissionDenied =>
      category == 'permission_denied' || statusCode == 403;

  bool get isValidationFailure =>
      category == 'validation_error' || statusCode == 400;

  bool get isStateConflict => category == 'state_conflict' || statusCode == 409;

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
