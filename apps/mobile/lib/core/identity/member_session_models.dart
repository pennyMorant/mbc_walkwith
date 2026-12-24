import '../api/wire_enum.dart';

class MemberCodeRequestResult {
  const MemberCodeRequestResult({
    required this.challengeId,
    required this.expiresInSeconds,
    required this.resendAfterSeconds,
    this.maskedEmail,
    this.devCode,
  });

  final String challengeId;
  final int expiresInSeconds;
  final int resendAfterSeconds;
  final String? maskedEmail;
  final String? devCode;
}

/// How a registration or federated sign-in ended: the `status` of
/// `memberAuthRegisterResponseSchema` and `memberFirebaseAuthResponseSchema`
/// in `packages/api_contracts/src/auth.ts`.
enum MemberRegistrationStatus {
  signedIn,
  pendingEmailVerification,
  pendingApproval,
}

/// A member's account status: `memberStatusSchema` in
/// `packages/api_contracts/src/members.ts`.
enum MemberStatus { active, inactive, pending, blocked }

/// A member's church role: `memberRoleSchema` in
/// `packages/api_contracts/src/members.ts`.
enum MemberRole { member, leader, pastor }

class MemberRegistrationResult {
  const MemberRegistrationResult._({
    required this.status,
    this.session,
    this.codeRequest,
    this.member,
  });

  factory MemberRegistrationResult.signedIn(MemberSession session) {
    return MemberRegistrationResult._(
      status: MemberRegistrationStatus.signedIn,
      session: session,
    );
  }

  factory MemberRegistrationResult.pendingEmailVerification(
    MemberCodeRequestResult codeRequest,
  ) {
    return MemberRegistrationResult._(
      status: MemberRegistrationStatus.pendingEmailVerification,
      codeRequest: codeRequest,
    );
  }

  factory MemberRegistrationResult.pendingApproval(MemberProfile member) {
    return MemberRegistrationResult._(
      status: MemberRegistrationStatus.pendingApproval,
      member: member,
    );
  }

  final MemberRegistrationStatus status;
  final MemberSession? session;
  final MemberCodeRequestResult? codeRequest;
  final MemberProfile? member;
}

class MemberSession {
  const MemberSession({required this.accessToken, required this.member});

  final String accessToken;
  final MemberProfile member;
}

class MemberNotificationSettings {
  const MemberNotificationSettings({
    required this.weeklyBulletin,
    required this.sermonPublished,
    required this.lifePostPublished,
    required this.prayerUpdates,
  });

  static const defaults = MemberNotificationSettings(
    weeklyBulletin: true,
    sermonPublished: true,
    lifePostPublished: true,
    prayerUpdates: false,
  );

  final bool weeklyBulletin;
  final bool sermonPublished;
  final bool lifePostPublished;
  final bool prayerUpdates;

  factory MemberNotificationSettings.fromJson(Map<String, Object?> json) {
    return MemberNotificationSettings(
      weeklyBulletin: _requiredBool(json, 'weeklyBulletin'),
      sermonPublished: _requiredBool(json, 'sermonPublished'),
      lifePostPublished: _requiredBool(json, 'lifePostPublished'),
      prayerUpdates: _requiredBool(json, 'prayerUpdates'),
    );
  }

  Map<String, Object?> toJson() {
    return {
      'weeklyBulletin': weeklyBulletin,
      'sermonPublished': sermonPublished,
      'lifePostPublished': lifePostPublished,
      'prayerUpdates': prayerUpdates,
    };
  }
}

class MemberProfile {
  const MemberProfile({
    required this.id,
    required this.email,
    required this.displayName,
    required this.roles,
    required this.appLocale,
    required this.fellowshipGroupId,
    required this.notificationSettings,
    this.phone,
    this.address,
    this.faithStartYear,
    this.baptizedYear,
    this.joinedChurchAt,
    this.emergencyContactName,
    this.emergencyContactPhone,
    this.status = MemberStatus.active,
    this.updatedAt,
  });

  final String id;
  final String email;
  final String displayName;
  final String? phone;
  final String? address;
  final int? faithStartYear;
  final int? baptizedYear;
  final String? joinedChurchAt;
  final String? emergencyContactName;
  final String? emergencyContactPhone;
  final MemberStatus status;
  final List<MemberRole> roles;
  final String appLocale;
  final String? fellowshipGroupId;
  final MemberNotificationSettings notificationSettings;

  /// When the backend last changed this member, which every profile save
  /// moves forward: of two answers, the later one is the newer profile.
  /// Every backend answer carries it; null only for a profile built on the
  /// device (the debug member).
  final DateTime? updatedAt;

  factory MemberProfile.fromJson(Map<String, Object?> json) {
    final roles = json['roles'];
    final notificationSettings = json['notificationSettings'];
    if (roles is! List<Object?> || roles.isEmpty) {
      throw const FormatException('Member roles are missing.');
    }
    if (notificationSettings is! Map<String, Object?>) {
      throw const FormatException('Member notification settings are missing.');
    }
    return MemberProfile(
      id: _requiredString(json, 'id'),
      email: _requiredString(json, 'email'),
      displayName: _requiredString(json, 'displayName'),
      phone: _optional<String>(json, 'phone'),
      address: _optional<String>(json, 'address'),
      faithStartYear: _optional<int>(json, 'faithStartYear'),
      baptizedYear: _optional<int>(json, 'baptizedYear'),
      joinedChurchAt: _optional<String>(json, 'joinedChurchAt'),
      emergencyContactName: _optional<String>(json, 'emergencyContactName'),
      emergencyContactPhone: _optional<String>(json, 'emergencyContactPhone'),
      status: memberStatusWire.read(json, 'status'),
      roles: roles
          .map(
            (role) => role is String
                ? memberRoleWire.parse(role, field: 'roles')
                : throw const FormatException('Member role is invalid.'),
          )
          .toList(growable: false),
      appLocale: _requiredString(json, 'appLocale'),
      fellowshipGroupId: _optional<String>(json, 'fellowshipGroupId'),
      notificationSettings: MemberNotificationSettings.fromJson(
        notificationSettings,
      ),
      updatedAt: _requiredTime(json, 'updatedAt'),
    );
  }

  Map<String, Object?> toJson() {
    return {
      'id': id,
      'email': email,
      'displayName': displayName,
      'phone': phone,
      'address': address,
      'faithStartYear': faithStartYear,
      'baptizedYear': baptizedYear,
      'joinedChurchAt': joinedChurchAt,
      'emergencyContactName': emergencyContactName,
      'emergencyContactPhone': emergencyContactPhone,
      'status': memberStatusWire.wireName(status),
      'roles': [for (final role in roles) memberRoleWire.wireName(role)],
      'appLocale': appLocale,
      'fellowshipGroupId': fellowshipGroupId,
      'notificationSettings': notificationSettings.toJson(),
      'updatedAt': updatedAt?.toUtc().toIso8601String(),
    };
  }
}

const memberStatusWire = WireEnum(MemberStatus.values, _memberStatusWireName);

String _memberStatusWireName(MemberStatus status) => switch (status) {
  MemberStatus.active => 'active',
  MemberStatus.inactive => 'inactive',
  MemberStatus.pending => 'pending',
  MemberStatus.blocked => 'blocked',
};

const memberRoleWire = WireEnum(MemberRole.values, _memberRoleWireName);

String _memberRoleWireName(MemberRole role) => switch (role) {
  MemberRole.member => 'member',
  MemberRole.leader => 'leader',
  MemberRole.pastor => 'pastor',
};

String _requiredString(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is String && value.trim().isNotEmpty) {
    return value;
  }
  throw FormatException('Member field is missing: $key');
}

DateTime _requiredTime(Map<String, Object?> json, String key) {
  final value = json[key];
  final time = value is String ? DateTime.tryParse(value) : null;
  if (time == null) {
    throw FormatException('Member time is missing or invalid: $key');
  }
  return time;
}

/// [key]'s value, or null when it is missing or null; a value of another
/// type is a malformed answer, not a `TypeError`.
T? _optional<T extends Object>(Map<String, Object?> json, String key) {
  return switch (json[key]) {
    null => null,
    final T value => value,
    _ => throw FormatException('Member field has the wrong type: $key'),
  };
}

bool _requiredBool(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is bool) {
    return value;
  }
  throw FormatException('Member preference is missing: $key');
}

/// Secure storage could not read the stored session, for example while the
/// device is locked. Restore fails with it and the stored session is kept:
/// restoring again once storage can be read brings the member back. Storage
/// that can no longer decrypt its data after a device restore is reset by the
/// Android plugin (`resetOnError`) and reads as empty, a new device.
class StoredSessionUnreadable implements Exception {
  const StoredSessionUnreadable(this.cause);

  final Object cause;

  @override
  String toString() => 'StoredSessionUnreadable: ${cause.runtimeType}';
}
