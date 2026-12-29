import {
  directoryCityLimit,
  directoryEmailLimit,
  directoryHouseholdPeopleLimit,
  directoryImportHeadings,
  directoryImportRowLimit,
  directoryNameLimit,
  directoryPhoneLimit,
  isDirectoryEmail,
  isDirectoryPhone,
  type DirectoryHouseholdContent,
  type DirectoryImportColumn,
  type DirectoryImportHousehold,
  type DirectoryImportPreview,
  type DirectoryImportProblem
} from "@mbc/api-contracts";

import type { DirectoryHouseholdRecord } from "./church_directory.repository.js";

type ImportedPerson = DirectoryImportHousehold["people"][number];
type Household = Omit<DirectoryImportHousehold, "sameAs">;

/**
 * Reads a list a spreadsheet saved as CSV: a person to a line, and people
 * with the same text under "Household" are one family. Nothing is guessed: a
 * line that does not fit is a problem to correct in the file.
 */
export function readDirectoryImport(
  csv: string,
  existing: DirectoryHouseholdRecord[]
): DirectoryImportPreview {
  const problems: DirectoryImportProblem[] = [];
  const report = (line: number, code: DirectoryImportProblem["code"]) =>
    problems.push({ line, code });
  const { rows: all, unclosedRow } = csvRows(csv);
  const [headings = [], ...rows] = all;
  const { columns, repeated, ignoredColumns } = columnsOf(headings);
  const nothing = { households: [], ignoredColumns, problems };
  if (unclosedRow !== null) {
    // Everything after the quote is in one cell: nothing else can be told.
    report(unclosedRow + 1, "cells_broken");
    return nothing;
  }
  if (repeated) report(1, "column_repeated");
  if (!columns.has("nameZh") && !columns.has("nameEn")) {
    report(1, "name_column_missing");
    return nothing;
  }
  const lines = rows
    .map((cells, index) => ({ cells, line: index + 2 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim()));
  if (lines.length === 0) report(1, "no_rows");
  if (lines.length > directoryImportRowLimit) {
    report(1, "too_many_rows");
    return nothing;
  }
  const read = new Set(columns.values());
  /**
   * A value under no heading, a quote that opens nothing, or a line break
   * where a quote may have swallowed the next lines. A note in a column that
   * is left out may have breaks.
   */
  const isBroken = (cell: string, at: number) =>
    cell !== "" &&
    (!headings[at]?.trim() ||
      cell.startsWith('"') ||
      (read.has(at) ? /[\r\n]/ : /[\r\n].*[,;\t]/).test(cell));
  const households = new Map<string, Household>();
  for (const { cells, line } of lines) {
    const value = (column: DirectoryImportColumn) =>
      (cells[columns.get(column) ?? -1] ?? "").trim();
    if (cells.some((cell, at) => isBroken(cell.trim(), at))) {
      report(line, "cells_broken");
    }
    const person = readPerson(value, (code) => report(line, code));
    const city = value("city");
    if (city.length > directoryCityLimit) report(line, "text_too_long");
    const family = value("household");
    if ([family, person.nameZh, person.nameEn, city].some(isUnreadable)) {
      report(line, "text_unreadable");
    }
    // Without a name for the family, the line is a household of its own.
    const key = family ? `family ${family}` : `line ${line}`;
    const household = households.get(key);
    if (!household) {
      households.set(key, { line, city, people: [person] });
      continue;
    }
    household.people.push(person);
    if (household.people.length === directoryHouseholdPeopleLimit + 1) {
      report(line, "too_many_people");
    }
    if (city && household.city && city !== household.city) {
      report(line, "city_differs");
    }
    household.city ||= city;
  }
  for (const { line, people } of households.values()) {
    if (people.every((person) => person.isChild)) report(line, "adult_missing");
  }
  problems.sort((left, right) => left.line - right.line);
  return {
    households: withSamePeople([...households.values()], existing),
    ignoredColumns,
    problems
  };
}

export function importedContent({
  city,
  people
}: Household): DirectoryHouseholdContent {
  return {
    city,
    people: people.map((person) => ({
      id: null,
      ...person,
      showsPhone: true,
      showsEmail: true
    }))
  };
}

function readPerson(
  value: (column: DirectoryImportColumn) => string,
  report: (code: DirectoryImportProblem["code"]) => void
): ImportedPerson {
  const role = answer(value("role"), adultWords, childWords);
  if (role === null) report("role_unknown");
  const shown = answer(value("shown"), noWords, yesWords);
  if (shown === null) report("shown_unknown");
  const person = {
    nameZh: value("nameZh"),
    nameEn: value("nameEn"),
    isChild: role ?? false,
    isShown: shown ?? false,
    phone: value("phone"),
    email: value("email")
  };
  if (!person.nameZh && !person.nameEn) report("name_missing");
  if (
    person.nameZh.length > directoryNameLimit ||
    person.nameEn.length > directoryNameLimit
  ) {
    report("text_too_long");
  }
  if (person.isChild && (person.phone || person.email)) report("child_contact");
  if (
    person.phone &&
    (person.phone.length > directoryPhoneLimit ||
      !isDirectoryPhone(person.phone))
  ) {
    report("phone_invalid");
  }
  if (
    person.email &&
    (person.email.length > directoryEmailLimit ||
      !isDirectoryEmail(person.email))
  ) {
    report("email_invalid");
  }
  return person;
}

const adultWords = ["adult", "adulto", "adulta", "大人", "成人", "成年人"];
const childWords = ["child", "niño", "niña", "孩子", "小孩", "儿童", "兒童"];
const noWords = ["no", "n", "false", "0", "否", "不"];
const yesWords = ["yes", "y", "sí", "si", "true", "1", "是"];

/** False for one of the first words or no answer, true for the second. */
function answer(value: string, no: string[], yes: string[]) {
  const word = value.toLowerCase();
  if (!word || no.includes(word)) return false;
  return yes.includes(word) ? true : null;
}

function columnsOf(headings: string[]) {
  const columns = new Map<DirectoryImportColumn, number>();
  const names = headings.map(plainHeading);
  const known = new Map(
    Object.entries(directoryImportHeadings).flatMap(([column, headings]) =>
      headings.map((heading) => [
        plainHeading(heading),
        column as DirectoryImportColumn
      ])
    )
  );
  const ignoredColumns: string[] = [];
  let repeated = false;
  names.forEach((name, at) => {
    const column = known.get(name);
    if (column && columns.has(column)) repeated = true;
    else if (column) columns.set(column, at);
    else if (name) ignoredColumns.push(headings[at]!.trim());
  });
  return { columns, repeated, ignoredColumns };
}

/** What Excel leaves of Chinese in a CSV that is not UTF-8. */
function isUnreadable(text: string) {
  return /\uFFFD|\?{2}|^\?$/.test(text);
}

function plainHeading(heading: string) {
  return heading.normalize("NFKC").toLowerCase().replace(/[\s\-_*:：]/g, "");
}

/** Names who looks the same: one phone, one email, or the very same name. */
function withSamePeople(
  households: Household[],
  existing: DirectoryHouseholdRecord[]
): DirectoryImportHousehold[] {
  const known = new Map<string, string>();
  const remember = (person: Omit<ImportedPerson, "isChild" | "isShown">) => {
    for (const mark of marksOf(person)) {
      if (!known.has(mark)) known.set(mark, person.nameZh || person.nameEn);
    }
  };
  const adultsOf = <T extends { isChild: boolean }>(people: T[]) =>
    people.filter((person) => !person.isChild);
  for (const { people } of existing) adultsOf(people).forEach(remember);
  return households.map((household) => {
    const adults = adultsOf(household.people);
    const sameAs = new Set(
      adults.flatMap((person) =>
        marksOf(person).flatMap((mark) => known.get(mark) ?? [])
      )
    );
    adults.forEach(remember);
    return { ...household, sameAs: [...sameAs] };
  });
}

function marksOf({
  nameZh,
  nameEn,
  phone,
  email
}: Pick<ImportedPerson, "nameZh" | "nameEn" | "phone" | "email">) {
  const digits = phone.replace(/\D/g, "").slice(-10);
  return [
    nameZh && `zh ${nameZh}`,
    nameEn && `en ${nameEn.toLowerCase().replace(/\s+/g, " ")}`,
    digits && `phone ${digits}`,
    email && `email ${email.toLowerCase()}`
  ].filter(Boolean);
}

/** The cells of each row, separated as the first line is. */
function csvRows(text: string): {
  rows: string[][];
  /** The row whose quotes never close, if one does not. */
  unclosedRow: number | null;
} {
  const csv = text.replace(/^\uFEFF/, "");
  const firstLine = csv.split(/[\r\n]/, 1)[0]!;
  const separator =
    ["\t", ";"].find(
      (mark) => firstLine.split(mark).length > firstLine.split(",").length
    ) ?? ",";
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let at = 0; at < csv.length; at += 1) {
    const char = csv[at]!;
    const row = rows.at(-1)!;
    const append = (text: string) => row.push((row.pop() ?? "") + text);
    if (quoted) {
      if (char !== '"') append(char);
      else if (csv[at + 1] === '"') {
        append(char);
        at += 1;
      } else quoted = false;
    } else if (char === '"' && row.at(-1) === "") {
      quoted = true;
    } else if (char === separator) {
      row.push("");
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && csv[at + 1] === "\n") at += 1;
      rows.push([""]);
    } else {
      append(char);
    }
  }
  return { rows, unclosedRow: quoted ? rows.length - 1 : null };
}
