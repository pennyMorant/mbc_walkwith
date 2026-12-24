import '../../../l10n/app_localizations.dart';
import '../domain/ministry_group.dart';

String ministryGroupActionLabel(AppLocalizations l10n, MinistryGroup group) {
  if (group.isMember) {
    return l10n.groupAlreadyMember;
  }
  if (group.hasSubmittedApplication) {
    return l10n.groupWithdrawAction;
  }
  if (group.isFull) {
    return l10n.groupCapacityFull;
  }
  return l10n.groupApplyAction;
}

String? ministryGroupStatusLabel(AppLocalizations l10n, MinistryGroup group) {
  if (group.isMember) {
    return l10n.groupAlreadyMember;
  }
  if (group.hasSubmittedApplication) {
    return l10n.groupApplicationSubmitted;
  }
  return null;
}
