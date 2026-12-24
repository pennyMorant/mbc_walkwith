import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/shared/utils/backend_message.dart';

/// Sign-in and notification screens show the backend's message, or their
/// own copy when there is none to show.
void main() {
  test('shows the backend\'s message for the member', () {
    for (final error in const [
      ApiError(
        message: 'The verification code is invalid.',
        code: 'member_verification_code_invalid',
      ),
      ApiError(
        message: 'The notification was archived.',
        code: 'notification_archived',
      ),
    ]) {
      expect(backendMessageOr(error, fallback: 'Try again.'), error.message);
    }
  });

  test('shows the screen\'s copy for a failure in the App or a message not '
      'written for members', () {
    for (final error in [
      const FormatException('Missing member response object: data'),
      StateError('Remote inbox mutation failed.'),
      const ApiError(
        message: 'Internal server error.',
        statusCode: 500,
        code: 'internal_error',
      ),
      const ApiError(
        message: 'No connection.',
        code: ApiError.networkRequestFailedCode,
      ),
    ]) {
      expect(
        backendMessageOr(error, fallback: 'Try again.'),
        'Try again.',
        reason: '$error',
      );
    }
  });
}
