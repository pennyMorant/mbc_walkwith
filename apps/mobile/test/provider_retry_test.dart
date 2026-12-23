import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_models.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';

void main() {
  test('retries a request that may pass on a second try, twice', () {
    const transient = [
      ApiError(message: 'No response.'),
      ApiError(message: 'Timed out.', statusCode: 408),
      ApiError(message: 'Slow down.', statusCode: 429),
      ApiError(message: 'Unavailable.', statusCode: 503),
      ApiError(message: 'Busy.', statusCode: 409, retryable: true),
    ];
    for (final error in transient) {
      expect(appProviderRetry(0, error), isNotNull, reason: '$error');
      expect(appProviderRetry(1, error), isNotNull, reason: '$error');
      expect(appProviderRetry(2, error), isNull, reason: '$error');
    }
  });

  test('keeps every other failure for the screen to show at once', () {
    const failures = <Object>[
      ApiError(message: 'Not found.', statusCode: 404),
      ApiError(message: 'Sign in.', statusCode: 401),
      ApiError(message: 'Invalid.', statusCode: 422, retryable: false),
      FormatException('Malformed response.'),
      StoredSessionUnreadable('locked'),
    ];
    for (final error in failures) {
      expect(appProviderRetry(0, error), isNull, reason: '$error');
    }
    expect(appProviderRetry(0, StateError('App code broke.')), isNull);
  });
}
