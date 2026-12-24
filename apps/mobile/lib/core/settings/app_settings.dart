import '../api/wire_enum.dart';

/// Who may register from the App: `memberRegistrationModeSchema` in
/// `packages/api_contracts/src/auth.ts`.
enum MemberRegistrationMode { open, closed, adminOnly }

class AppSettings {
  const AppSettings({
    required this.churchName,
    required this.defaultLocale,
    required this.prayerEnabled,
    required this.givingEnabled,
    this.churchAbout = '',
    this.churchAddress = '',
    this.churchMapUrl = '',
    this.churchContactPhone = '',
    this.churchContactEmail = '',
    this.privacyPolicyUrl = '',
    this.termsOfUseUrl = '',
    this.memberRegistrationMode = MemberRegistrationMode.open,
    this.memberRequireEmailVerification = true,
    this.memberRequireAdminApproval = false,
    this.memberRegistrationHelpText = '',
  });

  factory AppSettings.fromSettingMap(Map<String, Object?> values) {
    return AppSettings(
      churchName: _stringValue(values['church.name'], defaults.churchName),
      defaultLocale: _stringValue(
        values['app.defaultLocale'],
        defaults.defaultLocale,
      ),
      churchAbout: _stringValue(values['church.about'], defaults.churchAbout),
      churchAddress: _stringValue(
        values['church.address'],
        defaults.churchAddress,
      ),
      churchMapUrl: _stringValue(
        values['church.mapUrl'],
        defaults.churchMapUrl,
      ),
      churchContactPhone: _stringValue(
        values['church.contactPhone'],
        defaults.churchContactPhone,
      ),
      churchContactEmail: _stringValue(
        values['church.contactEmail'],
        defaults.churchContactEmail,
      ),
      privacyPolicyUrl: _stringValue(
        values['legal.privacyPolicyUrl'],
        defaults.privacyPolicyUrl,
      ),
      termsOfUseUrl: _stringValue(
        values['legal.termsOfUseUrl'],
        defaults.termsOfUseUrl,
      ),
      prayerEnabled: _switchValue(
        values,
        'features.prayerEnabled',
        defaults.prayerEnabled,
      ),
      givingEnabled: _switchValue(
        values,
        'features.givingEnabled',
        defaults.givingEnabled,
      ),
      memberRegistrationMode: _registrationMode(
        values['member.registrationMode'],
      ),
      memberRequireEmailVerification: _boolValue(
        values['member.requireEmailVerification'],
        defaults.memberRequireEmailVerification,
      ),
      memberRequireAdminApproval: _boolValue(
        values['member.requireAdminApproval'],
        defaults.memberRequireAdminApproval,
      ),
      memberRegistrationHelpText: _stringValue(
        values['member.registrationHelpText'],
        defaults.memberRegistrationHelpText,
      ),
    );
  }

  static const defaults = AppSettings(
    churchName: 'MBCG',
    defaultLocale: 'system',
    prayerEnabled: true,
    givingEnabled: true,
    churchAbout: '',
    churchAddress: '',
    churchMapUrl: '',
    churchContactPhone: '',
    churchContactEmail: '',
    privacyPolicyUrl: '',
    termsOfUseUrl: '',
    memberRegistrationMode: MemberRegistrationMode.open,
    memberRequireEmailVerification: true,
    memberRequireAdminApproval: false,
    memberRegistrationHelpText: '',
  );

  static const unavailable = AppSettings(
    churchName: 'MBCG',
    defaultLocale: 'system',
    prayerEnabled: false,
    givingEnabled: false,
    memberRegistrationMode: MemberRegistrationMode.closed,
    memberRequireEmailVerification: true,
    memberRequireAdminApproval: false,
    memberRegistrationHelpText: '',
  );

  final String churchName;
  final String defaultLocale;
  final bool prayerEnabled;
  final bool givingEnabled;
  final String churchAbout;
  final String churchAddress;
  final String churchMapUrl;
  final String churchContactPhone;
  final String churchContactEmail;
  final String privacyPolicyUrl;
  final String termsOfUseUrl;
  final MemberRegistrationMode memberRegistrationMode;
  final bool memberRequireEmailVerification;
  final bool memberRequireAdminApproval;
  final String memberRegistrationHelpText;

  bool get memberRegistrationOpen =>
      memberRegistrationMode == MemberRegistrationMode.open;
}

String _stringValue(Object? value, String fallback) {
  return value is String && value.trim().isNotEmpty ? value : fallback;
}

/// The registration mode as the backend reads it
/// (`MemberAuthService.getRegistrationSettings`): a value outside the
/// contract, a missing one included, is [MemberRegistrationMode.open], so the
/// App offers registration exactly when the backend accepts it. Settings
/// values are not typed on the wire (`appSettingSchema`), so this is not a
/// contract failure.
MemberRegistrationMode _registrationMode(Object? value) {
  return (value is String ? _registrationModeWire.tryParse(value) : null) ??
      MemberRegistrationMode.open;
}

const _registrationModeWire = WireEnum(
  MemberRegistrationMode.values,
  _registrationModeWireName,
);

String _registrationModeWireName(MemberRegistrationMode mode) => switch (mode) {
  MemberRegistrationMode.open => 'open',
  MemberRegistrationMode.closed => 'closed',
  MemberRegistrationMode.adminOnly => 'admin_only',
};

bool _boolValue(Object? value, bool fallback) {
  if (value is bool) {
    return value;
  }
  if (value is String) {
    return value == 'true' || value == '1';
  }
  return fallback;
}

/// A feature switch reads as the backend's `FeatureSwitches` does: on only
/// when its value is `true`, so the App never shows an entry point whose
/// writes the backend refuses. A key the response does not carry keeps
/// [fallback].
bool _switchValue(Map<String, Object?> values, String key, bool fallback) {
  return values.containsKey(key) ? values[key] == true : fallback;
}
