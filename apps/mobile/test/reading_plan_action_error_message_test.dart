import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/reading_plan_action_error_message.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

void main() {
  final l10n = lookupAppLocalizations(const Locale('en'));

  String messageFor(Object error) => readingPlanActionErrorMessage(l10n, error);

  test('a plan that no longer takes check-ins says so', () {
    expect(
      messageFor(
        const ApiError(
          message: 'Reading plan progress is not open for updates.',
          statusCode: 409,
          code: 'reading_plan_progress_closed',
          retryable: false,
          nextAction: 'refresh',
        ),
      ),
      l10n.readingPlanProgressClosedError,
    );
  });

  test('a plan that changed meanwhile says so', () {
    expect(
      messageFor(
        const ApiError(
          message: 'Reading plan assignment status transition is invalid.',
          statusCode: 409,
          code: 'reading_plan_assignment_transition_invalid',
          retryable: false,
        ),
      ),
      l10n.readingPlanChangedError,
    );
    expect(
      messageFor(
        const ApiError(
          message: 'Reading plan assignment not found.',
          statusCode: 404,
          code: 'reading_plan_assignment_not_found',
          retryable: false,
          nextAction: 'refresh',
        ),
      ),
      l10n.readingPlanChangedError,
    );
  });

  test("another refusal shows the server's message", () {
    expect(
      messageFor(
        const ApiError(
          message: 'This reading plan requires member access.',
          statusCode: 403,
          code: 'reading_plan_permission_denied',
          retryable: false,
          nextAction: 'sign_in',
        ),
      ),
      'This reading plan requires member access.',
    );
  });

  test('a request that got no answer, or an App failure, asks to try '
      'again', () {
    expect(
      messageFor(
        const ApiError(
          message: 'Connection timed out',
          code: 'network_request_failed',
          retryable: true,
        ),
      ),
      l10n.readingPlanActionError,
    );
    expect(
      messageFor(const FormatException('bad envelope')),
      l10n.readingPlanActionError,
    );
  });
}
