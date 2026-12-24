import '../config/app_config.dart';
import 'member_session_models.dart';

/// The fixed member session that the debug auth bypass signs in as, or null
/// when the bypass is off.
MemberSession? debugMemberSession(AppConfig config) {
  if (!config.debugMemberAuthBypass) {
    return null;
  }
  return MemberSession(
    accessToken: config.debugMemberAccessToken,
    member: const MemberProfile(
      id: 'debug-member',
      email: 'debug.member@mbc.local',
      displayName: 'Debug Member',
      phone: null,
      address: null,
      faithStartYear: null,
      baptizedYear: null,
      joinedChurchAt: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      status: MemberStatus.active,
      roles: [MemberRole.member],
      appLocale: 'en',
      fellowshipGroupId: 'friday-fellowship',
      notificationSettings: MemberNotificationSettings.defaults,
    ),
  );
}

bool isDebugMemberSession(MemberSession session, AppConfig config) {
  return config.debugMemberAuthBypass &&
      session.accessToken == config.debugMemberAccessToken &&
      session.member.id == 'debug-member';
}
