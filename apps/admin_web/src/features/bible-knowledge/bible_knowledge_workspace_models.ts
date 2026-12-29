import type {
  BibleKnowledgeEntity,
  BibleKnowledgeEntityType,
  BibleKnowledgeSection,
  BibleKnowledgeUpdateRequest,
  BibleKnowledgeUpsertRequest
} from "@mbc/api-contracts";

import type { BibleKnowledgeListFilters } from "@/core/api/bible_knowledge";
import { parseVerseId } from "@/core/i18n/bible_books";

export type BibleKnowledgeTranslationId = "web" | "cuvs" | "cuvt";

export type BibleKnowledgeFilterForm = {
  query: string;
  type: BibleKnowledgeEntityType | "";
  status: BibleKnowledgeEntity["status"] | "";
  locale: string;
  translationId: BibleKnowledgeTranslationId;
};

/** Names that mean the entry in one verse alone: "Saul" in "act.9.1". */
export type BibleKnowledgeVerseNames = { verseId: string; names: string };

export type BibleKnowledgeEditorForm = {
  id: string;
  type: BibleKnowledgeEntityType;
  name: string;
  category: string;
  summary: string;
  description: string;
  sections: BibleKnowledgeSection[];
  aliasesText: string;
  verseNames: BibleKnowledgeVerseNames[];
  status: BibleKnowledgeEntity["status"];
};

export type BibleKnowledgeEntityKey = Pick<
  BibleKnowledgeEntity,
  "id" | "locale" | "translationId"
>;

type BibleKnowledgeContentPayload = Omit<
  BibleKnowledgeUpsertRequest,
  "id" | "locale" | "translationId"
>;

export type BibleKnowledgeEditorContext = {
  entityKey: BibleKnowledgeEntityKey | null;
  locale: string;
  translationId: string;
};

export function createBibleKnowledgeFilterForm(): BibleKnowledgeFilterForm {
  return {
    query: "",
    type: "",
    status: "",
    locale: "en",
    translationId: "web"
  };
}

export function bibleKnowledgeFilterSnapshot(
  filters: BibleKnowledgeFilterForm
): BibleKnowledgeListFilters {
  return {
    query: filters.query.trim(),
    type: filters.type,
    status: filters.status,
    locale: filters.locale.trim() || "en",
    translationId: filters.translationId,
    limit: 50
  };
}

export function sameBibleKnowledgeFilters(
  current: BibleKnowledgeListFilters,
  next: BibleKnowledgeListFilters
) {
  return (
    current.query === next.query &&
    current.type === next.type &&
    current.status === next.status &&
    current.locale === next.locale &&
    current.translationId === next.translationId &&
    current.limit === next.limit
  );
}

export function createBibleKnowledgeEditorForm(): BibleKnowledgeEditorForm {
  return {
    id: "",
    type: "person",
    name: "",
    category: "",
    summary: "",
    description: "",
    sections: [createBibleKnowledgeSection()],
    aliasesText: "",
    verseNames: [],
    status: "draft"
  };
}

export function fillBibleKnowledgeEditorForm(
  form: BibleKnowledgeEditorForm,
  entity: BibleKnowledgeEntity
) {
  form.id = entity.id;
  form.type = entity.type;
  form.name = entity.name;
  form.category = entity.category;
  form.summary = entity.summary;
  form.description = entity.description;
  form.sections = entity.sections.length
    ? entity.sections.map((section) => ({ ...section }))
    : [
        {
          type: "overview",
          title: "Overview",
          body: entity.description
        }
      ];
  form.aliasesText = entity.aliases.join("\n");
  form.verseNames = Object.entries(entity.verseAliases).map(
    ([verseId, names]) => ({ verseId, names: names.join(", ") })
  );
  form.status = entity.status;
}

export function resetBibleKnowledgeEditorForm(form: BibleKnowledgeEditorForm) {
  Object.assign(form, createBibleKnowledgeEditorForm());
}

export function createBibleKnowledgeSection(): BibleKnowledgeSection {
  return { type: "overview", title: "Overview", body: "" };
}

export function moveBibleKnowledgeSection(
  sections: BibleKnowledgeSection[],
  index: number,
  direction: -1 | 1
) {
  const nextIndex = index + direction;
  const current = sections[index];
  const next = sections[nextIndex];
  if (!current || !next) return;
  sections[index] = next;
  sections[nextIndex] = current;
}

/**
 * What the entity form is missing when Save is pressed (`use_form_check`):
 * a message per field, or null.
 */
export function bibleKnowledgeEntityProblems(
  form: BibleKnowledgeEditorForm,
  t: (key: string) => string
) {
  return {
    id: form.id.trim() ? null : t("form.required"),
    name: form.name.trim() ? null : t("form.required"),
    category: form.category.trim() ? null : t("form.required"),
    verseNames: form.verseNames.some((row) => hasProblem(row, t))
      ? t("form.required")
      : null
  };
}

/** What one verse's row is missing; a row with nothing in it is left out. */
export function bibleKnowledgeVerseNamesProblems(
  row: BibleKnowledgeVerseNames,
  t: (key: string) => string
) {
  const names = splitNames(row.names).length > 0;
  // One this page cannot read is not a verse the App would find.
  const verse = parseVerseId(row.verseId) !== null;
  return {
    verseId: names && !verse ? t("form.choose") : null,
    names: row.verseId && !names ? t("form.required") : null
  };
}

function hasProblem(row: BibleKnowledgeVerseNames, t: (key: string) => string) {
  const { verseId, names } = bibleKnowledgeVerseNamesProblems(row, t);
  return Boolean(verseId ?? names);
}

export function bibleKnowledgeUpsertPayload(
  form: BibleKnowledgeEditorForm,
  context: Pick<BibleKnowledgeListFilters, "locale" | "translationId">
): BibleKnowledgeUpsertRequest {
  return {
    id: form.id.trim(),
    locale: context.locale?.trim() || "en",
    translationId: context.translationId ?? "web",
    ...bibleKnowledgeContentPayload(form)
  };
}

export function bibleKnowledgeUpdatePayload(
  form: BibleKnowledgeEditorForm
): BibleKnowledgeUpdateRequest {
  return bibleKnowledgeContentPayload(form);
}

function bibleKnowledgeContentPayload(
  form: BibleKnowledgeEditorForm
): BibleKnowledgeContentPayload {
  return {
    type: form.type,
    name: form.name.trim(),
    category: form.category.trim(),
    summary: form.summary.trim(),
    description: form.description.trim(),
    sections: form.sections
      .map((section) => ({
        type: section.type.trim() || "overview",
        title: section.title.trim() || "Overview",
        body: section.body.trim()
      }))
      .filter((section) => section.body.length > 0),
    aliases: splitNames(form.aliasesText),
    verseAliases: verseAliasesOf(form.verseNames),
    status: form.status
  };
}

export function bibleKnowledgeEntityKey(
  entity: BibleKnowledgeEntity
): BibleKnowledgeEntityKey {
  return {
    id: entity.id,
    locale: entity.locale,
    translationId: entity.translationId
  };
}

export function bibleKnowledgeEditorContext(
  entity: BibleKnowledgeEntity | null,
  filters: Pick<BibleKnowledgeListFilters, "locale" | "translationId">
): BibleKnowledgeEditorContext {
  const entityKey = entity ? bibleKnowledgeEntityKey(entity) : null;
  return {
    entityKey,
    locale: entityKey?.locale ?? filters.locale ?? "en",
    translationId: entityKey?.translationId ?? filters.translationId ?? "web"
  };
}

export function sameBibleKnowledgeEditorContext(
  current: BibleKnowledgeEditorContext,
  command: BibleKnowledgeEditorContext
) {
  return (
    sameBibleKnowledgeEntityKey(current.entityKey, command.entityKey) &&
    current.locale === command.locale &&
    current.translationId === command.translationId
  );
}

function sameBibleKnowledgeEntityKey(
  current: BibleKnowledgeEntityKey | null,
  command: BibleKnowledgeEntityKey | null
) {
  if (!current || !command) return current === command;
  return (
    current.id === command.id &&
    current.locale === command.locale &&
    current.translationId === command.translationId
  );
}

/** The rows as the App reads them: the names used in each verse. */
function verseAliasesOf(rows: BibleKnowledgeVerseNames[]) {
  const aliases: Record<string, string[]> = {};
  for (const { verseId, names } of rows) {
    const listed = splitNames(names);
    if (verseId && listed.length > 0) {
      aliases[verseId] = [...new Set([...(aliases[verseId] ?? []), ...listed])];
    }
  }
  return aliases;
}

function splitNames(text: string) {
  return text
    .split(/[\n,，、]/)
    .map((name) => name.trim())
    .filter(Boolean);
}
