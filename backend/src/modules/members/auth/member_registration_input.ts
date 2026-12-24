export function normalizeMemberEmail(email: string) {
  return email.trim().toLowerCase();
}

export function displayNameFromEmail(email: string) {
  return email.split("@")[0] || "Member";
}

export function registrationMemberInput(
  email: string,
  displayName: string,
  requireAdminApproval: boolean
) {
  return {
    email,
    displayName,
    status: requireAdminApproval ? ("pending" as const) : ("active" as const),
    roles: ["member" as const],
    appLocale: "en" as const,
    notificationSettings: {
      weeklyBulletin: true,
      sermonPublished: true,
      lifePostPublished: true,
      prayerUpdates: false
    }
  };
}
