import '../../../core/identity/member_session_models.dart';
import '../../../l10n/app_localizations.dart';

String memberStatusLabel(AppLocalizations l10n, MemberStatus status) {
  return switch (status) {
    MemberStatus.active => l10n.memberStatusActive,
    MemberStatus.inactive => l10n.memberStatusInactive,
    MemberStatus.pending => l10n.memberStatusPending,
    MemberStatus.blocked => l10n.memberStatusBlocked,
  };
}

String memberRoleLabel(AppLocalizations l10n, MemberRole role) {
  return switch (role) {
    MemberRole.member => l10n.memberRoleMember,
    MemberRole.leader => l10n.memberRoleLeader,
    MemberRole.pastor => l10n.memberRolePastor,
  };
}
