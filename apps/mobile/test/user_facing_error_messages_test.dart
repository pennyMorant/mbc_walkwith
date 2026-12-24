import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/features/life/application/event_registration_already_exists.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/event_check_in_error_message.dart';
import 'package:mbc_walkwith/features/life/presentation/event_registration_error_message.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';
import 'package:mbc_walkwith/shared/domain/request_text_limit.dart';
import 'package:mbc_walkwith/shared/utils/ai_error_messages.dart';

/// Event registration and check-in copy for the failures the backend and
/// the transport really produce. Envelopes follow
/// `backend/src/shared/http/error-handler.ts` with the errors of
/// `backend/src/modules/life/event_registration_errors.ts` and
/// `backend/src/modules/members/auth/member-auth-errors.ts`.
void main() {
  final l10n = AppLocalizationsEn();

  group('event registration', () {
    test('stable codes keep their own copy', () {
      final cases = {
        _capacityFull: l10n.eventRegistrationFull,
        _eventNotFound: l10n.eventRegistrationUnavailable,
        _deadlinePassed: l10n.eventRegistrationClosed,
        _partySizeInvalid: l10n.eventRegistrationPartySizeInvalid,
        _registrationNotFound: l10n.eventRegistrationNotFound,
        _alreadyRegistered: l10n.eventRegistrationAlreadyRegisteredUnchanged,
        _checkedInLocked: l10n.eventRegistrationCheckInLocked,
      };
      for (final MapEntry(key: error, value: copy) in cases.entries) {
        expect(eventRegistrationErrorMessage(l10n, error), copy);
      }
    });

    test('a repeat registration points to Save changes only while the '
        'reloaded registration can still be changed', () {
      LifePost reloaded(EventRegistrationStatus status, {DateTime? deadline}) =>
          LifePost(
            id: 'event-1',
            type: LifePostType.event,
            title: 'Church picnic',
            body: '',
            meta: '',
            iconName: 'event',
            registrationEnabled: true,
            registrationDeadline: deadline,
            registrationSummary: EventRegistrationSummary(
              enabled: true,
              registeredCount: 1,
              myRegistrationStatus: status,
              myPartySize: 1,
            ),
          );
      String copy(LifePost post) => eventRegistrationErrorMessage(
        l10n,
        EventRegistrationAlreadyExists(_alreadyRegistered, current: post),
      );

      expect(
        copy(reloaded(EventRegistrationStatus.confirmed)),
        l10n.eventRegistrationAlreadyRegistered,
      );
      for (final locked in [
        reloaded(EventRegistrationStatus.checkedIn),
        reloaded(
          EventRegistrationStatus.confirmed,
          deadline: DateTime.now().subtract(const Duration(hours: 1)),
        ),
      ]) {
        expect(copy(locked), l10n.eventRegistrationAlreadyRegisteredUnchanged);
      }
    });

    test('an ended or missing session asks to sign in', () {
      for (final error in [
        const MemberSignInRequired(),
        _memberAuthRequired,
        _memberSessionInvalid,
        _memberAccountInactive,
      ]) {
        expect(
          eventRegistrationErrorMessage(l10n, error),
          l10n.eventRegistrationSignInBody,
        );
      }
    });

    test('no answer, a proxy page or a server failure asks to retry', () {
      for (final error in [_offline, _proxyPage, _serverFailure]) {
        expect(
          eventRegistrationErrorMessage(l10n, error),
          l10n.eventRequestRetry,
        );
      }
    });

    test('a request the schema refused or a note too long to send has '
        'screen copy, never developer text', () {
      expect(
        eventRegistrationErrorMessage(l10n, _requestInvalid),
        l10n.formRequestInvalidError,
      );
      expect(
        eventRegistrationErrorMessage(l10n, const RequestTextTooLong(500)),
        l10n.textTooLongError(500),
      );
    });

    test('another backend failure shows the backend message', () {
      expect(
        eventRegistrationErrorMessage(l10n, _codeExpired),
        'Event check-in QR code has expired.',
      );
    });

    test('a path the backend has no route for (an App newer than the '
        'backend) shows the screen\'s copy, not "Endpoint not found."', () {
      expect(
        eventRegistrationErrorMessage(l10n, _routeNotFound),
        l10n.eventRegistrationFailed,
      );
      expect(
        eventCheckInErrorMessage(l10n, _routeNotFound),
        l10n.eventCheckInFailed,
      );
    });

    test('an App failure shows generic copy, never its text', () {
      final message = eventRegistrationErrorMessage(
        l10n,
        StateError('parser failed'),
      );
      expect(message, l10n.eventRegistrationFailed);
      expect(message, isNot(contains('StateError')));
    });
  });

  group('event check-in', () {
    test('stable codes keep their own copy', () {
      final cases = {
        _codeInvalid: l10n.eventCheckInQrInvalid,
        _codeExpired: l10n.eventCheckInQrExpired,
        _codeDisabled: l10n.eventCheckInQrDisabled,
        _registrationNotFound: l10n.eventCheckInQrRegistrationRequired,
        _eventNotFound: l10n.eventRegistrationUnavailable,
        _registrationDisabled: l10n.eventRegistrationClosed,
      };
      for (final MapEntry(key: error, value: copy) in cases.entries) {
        expect(eventCheckInErrorMessage(l10n, error), copy);
      }
    });

    test('a scan outside the check-in window says which side it was on', () {
      expect(
        eventCheckInErrorMessage(l10n, _checkInWindow('before_window')),
        l10n.eventCheckInNotOpenYet,
      );
      expect(
        eventCheckInErrorMessage(l10n, _checkInWindow('after_window')),
        l10n.eventCheckInWindowClosed,
      );
      expect(
        eventCheckInErrorMessage(l10n, _checkedInLocked),
        l10n.eventCheckInNotAllowed,
      );
    });

    test('an ended or missing session asks to sign in to check in', () {
      for (final error in [
        const MemberSignInRequired(),
        _memberAuthRequired,
        _memberSessionInvalid,
        _memberAccountInactive,
      ]) {
        expect(
          eventCheckInErrorMessage(l10n, error),
          l10n.eventCheckInScanSignInRequired,
        );
      }
    });

    test('no answer, a proxy page or a server failure asks to retry', () {
      for (final error in [_offline, _proxyPage, _serverFailure]) {
        expect(eventCheckInErrorMessage(l10n, error), l10n.eventRequestRetry);
      }
    });

    test('a code the request schema refuses (too short or too long) is not '
        'the church\'s code', () {
      expect(
        eventCheckInErrorMessage(l10n, _requestInvalid),
        l10n.eventCheckInQrInvalid,
      );
    });

    test('another backend failure shows the backend message', () {
      expect(
        eventCheckInErrorMessage(l10n, _capacityFull),
        'Event registration is full.',
      );
    });

    test('an answer the App cannot read says the check-in is not '
        'confirmed', () {
      expect(
        eventCheckInErrorMessage(
          l10n,
          const FormatException('Event check-in response must be an object.'),
        ),
        l10n.eventCheckInUnconfirmed,
      );
    });

    test('an App failure shows generic copy, never its text', () {
      final message = eventCheckInErrorMessage(
        l10n,
        StateError('scanner failed'),
      );
      expect(message, l10n.eventCheckInFailed);
      expect(message, isNot(contains('StateError')));
    });
  });

  test('AI errors do not expose raw exception strings', () {
    expect(
      aiUserFacingErrorMessage(l10n, StateError('provider crashed')),
      l10n.aiStudyProviderFailed,
    );
    expect(
      aiUserFacingErrorMessage(l10n, StateError('provider crashed')),
      isNot(contains('StateError')),
    );
  });

  test('an AI provider that failed to answer shows the provider copy', () {
    for (final category in [
      ApiErrorCategory.providerRequestFailed,
      ApiErrorCategory.providerTimeout,
      ApiErrorCategory.providerNetworkFailed,
      ApiErrorCategory.providerResponseInvalid,
    ]) {
      expect(
        aiUserFacingErrorMessage(
          l10n,
          ApiError(
            message: 'Upstream returned 502 from the model endpoint.',
            statusCode: 502,
            code: 'ai_provider_request_failed',
            category: category,
            sourceLayer: ApiErrorSourceLayer.external,
          ),
        ),
        l10n.aiStudyProviderFailed,
      );
    }
  });

  test('AI API errors keep mapped user-facing messages', () {
    expect(
      aiUserFacingErrorMessage(
        l10n,
        const ApiError(message: 'Too many requests', code: 'ai_rate_limited'),
      ),
      l10n.aiStudyRateLimited,
    );
  });
}

final _options = RequestOptions(path: '/v1/member/life/check-in-code');

/// The App's error for a backend error envelope.
ApiError _backend(
  int status, {
  required String code,
  required String category,
  required String message,
  String sourceLayer = 'domain',
  bool retryable = false,
  String? nextAction,
  Map<String, Object?> evidence = const {},
}) {
  return apiErrorFromDioException(
    DioException.badResponse(
      statusCode: status,
      requestOptions: _options,
      response: Response(
        requestOptions: _options,
        statusCode: status,
        data: <String, Object?>{
          'error': <String, Object?>{
            'code': code,
            'category': category,
            'sourceLayer': sourceLayer,
            'message': message,
            'recoverable': true,
            'retryable': retryable,
            'evidence': {'requestId': 'req-1', ...evidence},
            'nextAction': nextAction,
            'details': <String, Object?>{},
          },
          'requestId': 'req-1',
        },
      ),
    ),
  );
}

final _capacityFull = _backend(
  409,
  code: 'event_capacity_full',
  category: 'state_conflict',
  message: 'Event registration is full.',
  nextAction: 'refresh',
);
final _eventNotFound = _backend(
  sourceLayer: 'feature',
  404,
  code: 'event_not_found',
  category: 'not_found',
  message: 'Event not found.',
  nextAction: 'refresh',
);
final _deadlinePassed = _backend(
  409,
  code: 'event_not_open',
  category: 'state_conflict',
  message: 'Registration deadline has passed.',
  nextAction: 'refresh',
);
final _registrationDisabled = _backend(
  409,
  code: 'event_not_open',
  category: 'state_conflict',
  message: 'Registration is not enabled for this event.',
  nextAction: 'refresh',
);
final _partySizeInvalid = _backend(
  400,
  code: 'event_party_size_invalid',
  category: 'validation_error',
  message: 'Party size exceeds the event limit.',
  nextAction: 'refresh',
);
final _registrationNotFound = _backend(
  sourceLayer: 'feature',
  404,
  code: 'registration_not_found',
  category: 'not_found',
  message: 'Event registration not found.',
  nextAction: 'refresh',
);
final _alreadyRegistered = _backend(
  409,
  code: 'registration_already_exists',
  category: 'state_conflict',
  message:
      'You are already registered for this event. Change the registration '
      'to update the party size or note.',
  nextAction: 'refresh',
);
final _checkedInLocked = _backend(
  409,
  code: 'check_in_not_allowed',
  category: 'state_conflict',
  message: 'Checked-in registrations cannot be edited by members.',
  nextAction: 'refresh',
);
ApiError _checkInWindow(String reason) => _backend(
  409,
  code: 'check_in_not_allowed',
  category: 'state_conflict',
  message: 'Event check-in is not open at this time.',
  nextAction: 'refresh',
  evidence: {'reason': reason},
);
final _codeInvalid = _backend(
  sourceLayer: 'feature',
  400,
  code: 'event_check_in_code_invalid',
  category: 'validation_error',
  message: 'Event check-in QR code is invalid.',
  nextAction: 'scan_again',
);
final _codeExpired = _backend(
  409,
  code: 'event_check_in_code_expired',
  category: 'state_conflict',
  message: 'Event check-in QR code has expired.',
  nextAction: 'ask_leader',
);
final _codeDisabled = _backend(
  409,
  code: 'event_check_in_code_disabled',
  category: 'state_conflict',
  message: 'Event check-in QR code has been disabled.',
  nextAction: 'ask_leader',
);
final _memberAuthRequired = _backend(
  sourceLayer: 'surface',
  401,
  code: 'member_auth_required',
  category: 'authentication_required',
  message: 'Member authentication is required.',
  nextAction: 'sign_in',
);
final _memberSessionInvalid = _backend(
  sourceLayer: 'feature',
  401,
  code: 'member_session_invalid',
  category: 'authentication_required',
  message: 'Member session is invalid.',
  nextAction: 'sign_in',
  evidence: {'reason': 'expired'},
);
final _memberAccountInactive = _backend(
  sourceLayer: 'feature',
  401,
  code: 'member_account_inactive',
  category: 'authentication_required',
  message: 'Member account is not active.',
  nextAction: 'sign_in',
);
final _requestInvalid = _backend(
  sourceLayer: 'surface',
  400,
  code: 'validation_failed',
  category: 'validation_error',
  message: 'Request validation failed.',
  nextAction: 'review_request',
);
final _routeNotFound = _backend(
  sourceLayer: 'surface',
  404,
  code: 'route_not_found',
  category: 'not_found',
  message: 'Endpoint not found.',
  nextAction: 'review_request',
);
final _serverFailure = _backend(
  sourceLayer: 'unknown',
  500,
  code: 'internal_error',
  category: 'internal_error',
  message: 'Internal server error.',
  retryable: true,
  nextAction: 'retry',
);
final _offline = apiErrorFromDioException(
  DioException.connectionError(
    requestOptions: _options,
    reason: "Failed host lookup: 'api.church.example'",
  ),
);
final _proxyPage = apiErrorFromDioException(
  DioException.badResponse(
    statusCode: 502,
    requestOptions: _options,
    response: Response(
      requestOptions: _options,
      statusCode: 502,
      data: '<html>Bad Gateway</html>',
    ),
  ),
);
