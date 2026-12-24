# Member Profile SDK

How the mobile App saves the signed-in member's own profile. The session,
sign-in and token rules stay in the [Auth SDK](auth.md).

## Self Profile Updates

- `PATCH /v1/member/profile` has two App SDK owners on `MemberSessionRepository`: `updateProfile()` for the profile form
  and `MemberAppLocaleUpdate.updateAppLocale` (`core/identity/member_app_locale.dart`) for `appLocale` alone.
- The App may update display name (required), phone, address, faith/baptism years, joined-church date, and emergency contact name and phone (`MemberProfileField`). `MemberProfileActions` refuses, before sending, a blank name, a year outside 1900–2100, a date that is not a real `YYYY-MM-DD`, and a text longer than the contract takes (`checkMemberProfileChanges` and `memberProfileTextLimit`, `features/mine/domain/`); the page only shows the copy for each. The language (`appLocale`) is not a profile form field; it follows the App (see below).
- A profile save sends only the fields the member changed
  (`Map<MemberProfileField, Object?>`, `core/identity/member_profile_field.dart`);
  the request is partial, so the backend keeps every other field and a save
  never writes an older copy back over a field the member did not edit.
  Empty text and a null year clear a field.
- The profile page saves through `MemberProfileActions`
  (`features/mine/application/`), which compares the form with the values it
  was filled from. The form refills when a newer canonical profile arrives
  (the startup check, an admin edit) while it has no unsaved edits; unsaved
  edits are kept and only they are sent.
- The profile page shows the member's group by name, from the member's
  groups, or no group row; never the `fellowshipGroupId`. Mine's group tile
  names it with the same rule (`memberGroupLabel` in
  `mine/presentation/member_group_name.dart`).
- The member's `appLocale` follows the language the App shows
  (`member_app_locale.dart`): it is saved when a member's session settles and
  when the device language changes, once per session and language. The
  backend writes the inbox of a member with no push device in it.
- The App must not update roles, status, finance permissions, group ownership, or admin-only notes.

## Documentation Linkage

If self profile updates change, update:

- `docs/sdk/member_profile.md`
- `docs/features/member_profile.md`
- `docs/api.md`
- `packages/api_contracts/src/members.ts`
