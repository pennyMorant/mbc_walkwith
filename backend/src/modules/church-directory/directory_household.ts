import type {
  DirectoryHouseholdContent,
  DirectoryPersonSave
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type {
  DirectoryHouseholdRecord,
  DirectoryPersonRecord,
  DirectoryPhotoOwner
} from "./church_directory.repository.js";

/**
 * The household as a save leaves it, or null when the save names a person it
 * does not have. What a save does not carry stays with its person: the
 * photo, the account and the person's own choices. A child has none of them.
 */
export function savedHousehold(
  householdId: string,
  before: DirectoryHouseholdRecord | null,
  content: DirectoryHouseholdContent
): DirectoryHouseholdRecord | null {
  const known = new Map(before?.people.map((person) => [person.id, person]));
  if (content.people.some(({ id }) => id !== null && !known.has(id))) {
    return null;
  }
  return {
    id: householdId,
    city: content.city,
    photoId: before?.photoId ?? null,
    people: content.people.map((person) =>
      savedPerson(person, person.id === null ? undefined : known.get(person.id))
    ),
    revision: (before?.revision ?? 0) + 1,
    updatedAt: new Date().toISOString()
  };
}

function savedPerson(
  { id, ...person }: DirectoryPersonSave,
  before: DirectoryPersonRecord | undefined
): DirectoryPersonRecord {
  // A child has no account, so their link ends as any other does.
  const kept = person.isChild ? undefined : before;
  const ended = person.isChild ? before : undefined;
  return {
    id: id ?? randomUUID(),
    ...person,
    showsPhone: person.showsPhone && !ended?.hidesPhone,
    showsEmail: person.showsEmail && !ended?.hidesEmail,
    hidesPhone: kept?.hidesPhone ?? false,
    hidesEmail: kept?.hidesEmail ?? false,
    photoId: kept?.photoId ?? null,
    account: kept?.account ?? null
  };
}

/**
 * The person once no account is linked. Nobody could take their own choices
 * back any more, so they carry over into the co-workers' switches: ending a
 * link never shows what the person hid.
 */
export function unlinkedPerson(
  person: DirectoryPersonRecord
): DirectoryPersonRecord {
  return {
    ...person,
    account: null,
    showsPhone: person.showsPhone && !person.hidesPhone,
    showsEmail: person.showsEmail && !person.hidesEmail,
    hidesPhone: false,
    hidesEmail: false
  };
}

/** The photos of the household and its people, by id. */
export function photoIdsOf(household: DirectoryHouseholdRecord | null) {
  return [
    household?.photoId,
    ...(household?.people.map((person) => person.photoId) ?? [])
  ].filter((id): id is string => Boolean(id));
}

/** Members see a household once one of its adults is shown. */
export function isHouseholdShown(household: DirectoryHouseholdRecord) {
  return household.people.some((person) => person.isShown && !person.isChild);
}

const byName = new Intl.Collator("zh", { sensitivity: "base", numeric: true });

/** By the name of the first adult, Chinese ones by their pronunciation. */
export function compareHouseholds(left: NamedHousehold, right: NamedHousehold) {
  return (
    byName.compare(householdName(left), householdName(right)) ||
    left.id.localeCompare(right.id)
  );
}

type NamedHousehold = {
  id: string;
  people: Pick<DirectoryPersonRecord, "isChild" | "nameZh" | "nameEn">[];
};

function householdName({ people }: NamedHousehold) {
  const first = people.find((person) => !person.isChild) ?? people[0];
  return first ? first.nameZh || first.nameEn : "";
}

/** The household with this person in place of the one of the same id. */
export function withPerson(
  household: DirectoryHouseholdRecord,
  changed: DirectoryPersonRecord
): DirectoryHouseholdRecord {
  return {
    ...household,
    revision: household.revision + 1,
    people: household.people.map((person) =>
      person.id === changed.id ? changed : person
    )
  };
}

/** Null when the photo is of no adult in the household. */
export function withPhoto(
  household: DirectoryHouseholdRecord,
  { personId }: Pick<DirectoryPhotoOwner, "personId">,
  photoId: string | null
): DirectoryHouseholdRecord | null {
  if (personId === null) return { ...household, photoId };
  const adult = household.people.find(
    (person) => person.id === personId && !person.isChild
  );
  return adult
    ? {
        ...household,
        people: household.people.map((person) =>
          person === adult ? { ...person, photoId } : person
        )
      }
    : null;
}
