import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/shared/utils/action_error_message.dart';

void main() {
  test('keeps explicit API messages', () {
    expect(
      actionErrorMessage(
        const ApiError(message: 'The group is full.', code: 'group_full'),
        fallback: 'Try again.',
      ),
      'The group is full.',
    );
  });

  test('hides unexpected implementation errors', () {
    expect(
      actionErrorMessage(
        StateError('database connection leaked'),
        fallback: 'Try again.',
      ),
      'Try again.',
    );
  });

  test('a request the schema refused shows the form\'s copy when it has '
      'one', () {
    const requestInvalid = ApiError(
      message: 'Request validation failed.',
      statusCode: 400,
      code: 'validation_failed',
      category: ApiErrorCategory.validationError,
    );
    expect(
      actionErrorMessage(
        requestInvalid,
        fallback: 'Try again.',
        requestInvalid: 'Check the form.',
      ),
      'Check the form.',
    );
    expect(
      actionErrorMessage(
        const ApiError(message: 'The group is full.', code: 'group_full'),
        fallback: 'Try again.',
        requestInvalid: 'Check the form.',
      ),
      'The group is full.',
    );
  });

  test('a submission already sent with other details shows the form\'s '
      'copy, not the backend\'s English text', () {
    const alreadySent = ApiError(
      message: 'This prayer request form was already sent with other details.',
      statusCode: 409,
      code: 'idempotency_conflict',
      category: ApiErrorCategory.stateConflict,
      nextAction: 'refresh',
    );
    expect(
      actionErrorMessage(
        alreadySent,
        fallback: 'Try again.',
        submissionConflict: 'Already sent.',
      ),
      'Already sent.',
    );
  });

  test('asks a signed-out person to sign in when the action says so', () {
    expect(
      actionErrorMessage(
        const MemberSignInRequired(),
        fallback: 'Try again.',
        signInRequired: 'Sign in first.',
      ),
      'Sign in first.',
    );
    expect(
      actionErrorMessage(const MemberSignInRequired(), fallback: 'Try again.'),
      'Try again.',
    );
  });

  test('a session the backend refused asks to sign in, never shows its '
      'English text', () {
    const sessionExpired = ApiError(
      message: 'Member session has expired.',
      statusCode: 401,
      code: 'member_session_invalid',
      category: ApiErrorCategory.authenticationRequired,
      nextAction: 'sign_in',
    );
    expect(
      actionErrorMessage(
        sessionExpired,
        fallback: 'Try again.',
        signInRequired: 'Sign in first.',
      ),
      'Sign in first.',
    );
    expect(
      actionErrorMessage(sessionExpired, fallback: 'Try again.'),
      'Try again.',
    );
  });
}
