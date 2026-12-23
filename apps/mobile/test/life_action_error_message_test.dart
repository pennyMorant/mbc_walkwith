import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/features/life/presentation/life_action_error_message.dart';

void main() {
  test('keeps explicit API messages', () {
    expect(
      lifeActionErrorMessage(
        const ApiError(message: 'The group is full.', code: 'group_full'),
        fallback: 'Try again.',
      ),
      'The group is full.',
    );
  });

  test('hides unexpected implementation errors', () {
    expect(
      lifeActionErrorMessage(
        StateError('database connection leaked'),
        fallback: 'Try again.',
      ),
      'Try again.',
    );
  });

  test('asks a signed-out person to sign in when the action says so', () {
    expect(
      lifeActionErrorMessage(
        const MemberSignInRequired(),
        fallback: 'Try again.',
        signInRequired: 'Sign in first.',
      ),
      'Sign in first.',
    );
    expect(
      lifeActionErrorMessage(
        const MemberSignInRequired(),
        fallback: 'Try again.',
      ),
      'Try again.',
    );
  });
}
