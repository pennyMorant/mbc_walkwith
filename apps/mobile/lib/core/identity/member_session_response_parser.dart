import '../api/wire_enum.dart';
import 'member_session_models.dart';

/// Wire values of the registration and federated sign-in `status`
/// (`packages/api_contracts/src/auth.ts`).
const memberRegistrationStatusWire = WireEnum(
  MemberRegistrationStatus.values,
  _memberRegistrationStatusWireName,
);

String _memberRegistrationStatusWireName(MemberRegistrationStatus status) =>
    switch (status) {
      MemberRegistrationStatus.signedIn => 'signed_in',
      MemberRegistrationStatus.pendingEmailVerification =>
        'pending_email_verification',
      MemberRegistrationStatus.pendingApproval => 'pending_approval',
    };

class MemberSessionResponseParser {
  const MemberSessionResponseParser();

  MemberSession sessionFromEnvelope(Map<String, Object?> response) {
    return sessionFromData(_envelopeData(response));
  }

  /// The member of a `{ data: { member } }` answer: the session check
  /// (`/member/auth/me`) and profile saves (`PATCH /member/profile`).
  MemberProfile memberFromEnvelope(Map<String, Object?> response) {
    return MemberProfile.fromJson(
      _requiredMap(_envelopeData(response), 'member'),
    );
  }

  MemberSession sessionFromData(Map<String, Object?> data) {
    return MemberSession(
      accessToken: _requiredString(data, 'accessToken'),
      member: MemberProfile.fromJson(_requiredMap(data, 'member')),
    );
  }

  MemberRegistrationResult firebaseSignInFromEnvelope(
    Map<String, Object?> response,
  ) {
    final data = _envelopeData(response);
    return switch (memberRegistrationStatusWire.read(data, 'status')) {
      MemberRegistrationStatus.signedIn => MemberRegistrationResult.signedIn(
        sessionFromData(_requiredMap(data, 'session')),
      ),
      MemberRegistrationStatus.pendingApproval =>
        MemberRegistrationResult.pendingApproval(
          MemberProfile.fromJson(_requiredMap(data, 'member')),
        ),
      MemberRegistrationStatus.pendingEmailVerification =>
        throw const FormatException(
          'A Firebase sign-in never waits for email verification.',
        ),
    };
  }

  MemberRegistrationResult registrationFromEnvelope(
    Map<String, Object?> response,
  ) {
    final data = _envelopeData(response);
    return switch (memberRegistrationStatusWire.read(data, 'status')) {
      MemberRegistrationStatus.signedIn => MemberRegistrationResult.signedIn(
        sessionFromData(_requiredMap(data, 'session')),
      ),
      MemberRegistrationStatus.pendingApproval =>
        MemberRegistrationResult.pendingApproval(
          MemberProfile.fromJson(_requiredMap(data, 'member')),
        ),
      MemberRegistrationStatus.pendingEmailVerification =>
        MemberRegistrationResult.pendingEmailVerification(
          codeRequestFromData(_requiredMap(data, 'codeRequest')),
        ),
    };
  }

  MemberRegistrationResult verificationFromEnvelope(
    Map<String, Object?> response,
  ) {
    final data = _envelopeData(response);
    // A verified code answers with a session, which has no status, or with
    // the pending approval answer.
    if (data['status'] ==
        memberRegistrationStatusWire.wireName(
          MemberRegistrationStatus.pendingApproval,
        )) {
      return MemberRegistrationResult.pendingApproval(
        MemberProfile.fromJson(_requiredMap(data, 'member')),
      );
    }
    return MemberRegistrationResult.signedIn(sessionFromData(data));
  }

  MemberCodeRequestResult codeRequestFromEnvelope(
    Map<String, Object?> response,
  ) {
    return codeRequestFromData(_envelopeData(response));
  }

  MemberCodeRequestResult codeRequestFromData(Map<String, Object?> data) {
    return MemberCodeRequestResult(
      challengeId: _requiredString(data, 'challengeId'),
      expiresInSeconds: _requiredInt(data, 'expiresInSeconds'),
      maskedEmail: _optionalString(data, 'maskedEmail'),
      resendAfterSeconds: _requiredInt(data, 'resendAfterSeconds'),
      devCode: _optionalString(data, 'devCode'),
    );
  }
}

Map<String, Object?> _envelopeData(Map<String, Object?> response) {
  return _requiredMap(response, 'data');
}

Map<String, Object?> _requiredMap(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is Map<String, Object?>) {
    return value;
  }
  throw FormatException('Missing member response object: $key');
}

String _requiredString(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is String && value.trim().isNotEmpty) {
    return value;
  }
  throw FormatException('Missing member response text: $key');
}

String? _optionalString(Map<String, Object?> json, String key) {
  return switch (json[key]) {
    null => null,
    final String value => value,
    _ => throw FormatException('Member response text has the wrong type: $key'),
  };
}

int _requiredInt(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is int && value >= 0) {
    return value;
  }
  throw FormatException('Missing member response number: $key');
}
