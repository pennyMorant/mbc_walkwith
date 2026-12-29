import {
  type DirectoryHousehold,
  type DirectoryHouseholdContent,
  type DirectoryPerson,
  directoryHouseholdPeopleLimit,
  isDirectoryEmail,
  isDirectoryPhone
} from "@mbc/api-contracts";

import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export type DirectoryPersonForm = {
  /** Stays the same while the household is edited, also for a new person. */
  key: string;
  id: string | null;
  nameZh: string;
  nameEn: string;
  isChild: boolean;
  isShown: boolean;
  phone: string;
  email: string;
  showsPhone: boolean;
  showsEmail: boolean;
};

export type DirectoryHouseholdForm = {
  city: string;
  people: DirectoryPersonForm[];
};

export type DirectoryShown = "all" | "some" | "none";

export const peopleLimit = directoryHouseholdPeopleLimit;

export function newPerson(): DirectoryPersonForm {
  return {
    key: crypto.randomUUID(),
    id: null,
    nameZh: "",
    nameEn: "",
    isChild: false,
    isShown: false,
    phone: "",
    email: "",
    showsPhone: true,
    showsEmail: true
  };
}

export function householdForm(
  household: DirectoryHousehold | null
): DirectoryHouseholdForm {
  if (!household) return { city: "", people: [newPerson()] };
  return {
    city: household.city,
    people: household.people.map((person) => ({
      key: person.id,
      id: person.id,
      nameZh: person.nameZh,
      nameEn: person.nameEn,
      isChild: person.isChild,
      isShown: person.isShown,
      phone: person.phone,
      email: person.email,
      showsPhone: person.showsPhone,
      showsEmail: person.showsEmail
    }))
  };
}

/** What a save sends; a child's contact details are left out. */
export function householdContent(
  form: DirectoryHouseholdForm
): DirectoryHouseholdContent {
  return {
    city: form.city.trim(),
    people: form.people.map(({ key: _key, ...person }) => ({
      ...person,
      nameZh: person.nameZh.trim(),
      nameEn: person.nameEn.trim(),
      phone: person.isChild ? "" : person.phone.trim(),
      email: person.isChild ? "" : person.email.trim()
    }))
  };
}

/**
 * Whether the saved household holds just what was sent, whatever its ids. A
 * child's switches say nothing, and the backend may have turned them off.
 */
export function holdsContent(
  household: DirectoryHousehold,
  content: DirectoryHouseholdContent
) {
  return sameTexts(householdContent(householdForm(household)), content);
}

/**
 * Whether only a photo or an account differs. Ending a link can turn off
 * what the person showed; that belongs to the account.
 */
export function sameButPhotosAndAccounts(
  before: DirectoryHousehold,
  after: DirectoryHousehold
) {
  const accounts = new Map(
    before.people.map((person) => [person.id, person.account?.id])
  );
  const comparable = ({ city, people }: DirectoryHousehold) => ({
    city,
    people: people.map((person) => {
      const now = after.people.find(({ id }) => id === person.id);
      const relinked = now?.account?.id !== accounts.get(person.id);
      return {
        ...person,
        photoId: null,
        account: null,
        suggestedAccount: null,
        hidesPhone: null,
        hidesEmail: null,
        showsPhone: relinked || person.showsPhone,
        showsEmail: relinked || person.showsEmail
      };
    })
  });
  return JSON.stringify(comparable(before)) === JSON.stringify(comparable(after));
}

/** `before` with the photos and accounts of `after`, and nothing else new. */
export function withPhotosAndAccounts(
  before: DirectoryHousehold,
  after: DirectoryHousehold
): DirectoryHousehold {
  return {
    ...before,
    photoId: after.photoId,
    people: before.people.map((person) => {
      const now = after.people.find(({ id }) => id === person.id);
      return now
        ? {
            ...person,
            photoId: now.photoId,
            account: now.account,
            suggestedAccount: now.suggestedAccount
          }
        : person;
    })
  };
}

function sameTexts(
  first: DirectoryHouseholdContent,
  second: DirectoryHouseholdContent
) {
  const withoutIds = ({ city, people }: DirectoryHouseholdContent) =>
    JSON.stringify({
      city,
      people: people.map((person) => ({
        ...person,
        id: null,
        showsPhone: person.isChild || person.showsPhone,
        showsEmail: person.isChild || person.showsEmail
      }))
    });
  return withoutIds(first) === withoutIds(second);
}

/** The message keys under each person's fields, by `<key>.<field>`. */
export function personProblems({ people }: DirectoryHouseholdForm) {
  const problems: Record<string, string | null> = {
    adult: people.some((person) => !person.isChild)
      ? null
      : "directory.adultMissing"
  };
  for (const person of people) {
    const phone = person.phone.trim();
    const email = person.email.trim();
    problems[`${person.key}.name`] =
      person.nameZh.trim() || person.nameEn.trim()
        ? null
        : "directory.nameMissing";
    problems[`${person.key}.phone`] =
      person.isChild || !phone || isDirectoryPhone(phone)
        ? null
        : "directory.phoneInvalid";
    problems[`${person.key}.email`] =
      person.isChild || !email || isDirectoryEmail(email)
        ? null
        : "directory.emailInvalid";
  }
  return problems;
}

type Named = { nameZh: string; nameEn: string };

/** "陈大卫 David Chen", or the one there is. */
export function personName({ nameZh, nameEn }: Named) {
  return [nameZh.trim(), nameEn.trim()].filter(Boolean).join(" ");
}

export function householdName({ people }: { people: Named[] }) {
  return people.map(personName).join(" · ");
}

/** Children count once an adult shows: without one the household does not. */
export function householdShown({
  people
}: Pick<DirectoryHousehold, "people">): DirectoryShown {
  const shown = people.filter((person) => person.isShown);
  if (!shown.some((person) => !person.isChild)) return "none";
  return shown.length === people.length ? "all" : "some";
}

export const shownTones: Record<DirectoryShown, AdminStatusTone> = {
  all: "success",
  some: "warning",
  none: "neutral"
};

export function matchesDirectorySearch(
  { city, people }: DirectoryHousehold,
  text: string
) {
  const query = text.trim().toLowerCase();
  if (!query) return true;
  const digits = query.replace(/\D/g, "");
  return (
    city.toLowerCase().includes(query) ||
    people.some(
      (person) =>
        searchedTexts(person).some((value) =>
          value.toLowerCase().includes(query)
        ) ||
        (digits.length >= 3 && person.phone.replace(/\D/g, "").includes(digits))
    )
  );
}

function searchedTexts(person: DirectoryPerson) {
  return [person.nameZh, person.nameEn, person.phone, person.email];
}
