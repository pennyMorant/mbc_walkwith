import type { DirectoryImportResult } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type {
  DirectoryAudit,
  DirectoryHouseholdRecord,
  DirectoryPersonRecord
} from "./church_directory.repository.js";

export type DirectoryAction =
  | "save"
  | "delete"
  | "photo"
  | "link"
  | "privacy"
  | "import";

/**
 * Says what kind of thing changed and for how many people, never a name, a
 * number or an address: the log outlives the entry.
 */
export function directoryAudit(
  action: Exclude<DirectoryAction, "import">,
  actorUserId: string | null
): DirectoryAudit {
  return (before, after) => ({
    actorUserId,
    action: `directory_household.${action}`,
    resourceType: "directory_household",
    resourceId: (after ?? before)!.id,
    beforeJson: before && summary(before),
    afterJson: after && {
      ...summary(after),
      changedFields: before ? changedFields(before, after) : []
    }
  });
}

export function directoryImportAudit(
  importId: string,
  actorUserId: string | null,
  result: DirectoryImportResult
): AuditLogInput {
  return {
    actorUserId,
    action: "directory_household.import",
    resourceType: "directory_household",
    resourceId: importId,
    beforeJson: null,
    afterJson: result
  };
}

function summary({ people }: DirectoryHouseholdRecord) {
  return {
    peopleCount: people.length,
    shownCount: people.filter((person) => person.isShown).length
  };
}

const comparedFields = {
  name: ({ nameZh, nameEn }) => `${nameZh}\n${nameEn}`,
  role: ({ isChild }) => isChild,
  shown: ({ isShown }) => isShown,
  phone: ({ phone }) => phone,
  email: ({ email }) => email,
  phone_shown: ({ showsPhone, hidesPhone }) => showsPhone && !hidesPhone,
  email_shown: ({ showsEmail, hidesEmail }) => showsEmail && !hidesEmail,
  photo: ({ photoId }) => photoId,
  account: ({ account }) => account?.id ?? null
} satisfies Record<string, (person: DirectoryPersonRecord) => unknown>;

function changedFields(
  before: DirectoryHouseholdRecord,
  after: DirectoryHouseholdRecord
) {
  const earlier = new Map(before.people.map((person) => [person.id, person]));
  const changed = new Set<string>();
  if (before.city !== after.city) changed.add("city");
  if (before.photoId !== after.photoId) changed.add("photo");
  if (
    before.people.map(({ id }) => id).join() !==
    after.people.map(({ id }) => id).join()
  ) {
    changed.add("people");
  }
  for (const person of after.people) {
    const was = earlier.get(person.id);
    if (!was) continue;
    for (const [field, valueOf] of Object.entries(comparedFields)) {
      if (valueOf(was) !== valueOf(person)) changed.add(field);
    }
  }
  return [...changed];
}
