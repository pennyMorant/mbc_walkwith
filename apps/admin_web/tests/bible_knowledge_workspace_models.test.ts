import type { BibleKnowledgeEntity } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import {
  bibleKnowledgeEditorContext,
  bibleKnowledgeEntityProblems,
  bibleKnowledgeFilterSnapshot,
  bibleKnowledgeUpsertPayload,
  bibleKnowledgeVerseNamesProblems,
  createBibleKnowledgeEditorForm,
  createBibleKnowledgeFilterForm,
  fillBibleKnowledgeEditorForm,
  sameBibleKnowledgeEditorContext,
  sameBibleKnowledgeFilters
} from "../src/features/bible-knowledge/bible_knowledge_workspace_models";

describe("Bible knowledge workspace models", () => {
  test("names the id, name and category an entity is missing", () => {
    const form = createBibleKnowledgeEditorForm();
    form.name = "Paul";

    expect(bibleKnowledgeEntityProblems(form, (key) => key)).toEqual({
      id: "form.required",
      name: null,
      category: "form.required",
      verseNames: null
    });
  });

  test("normalizes an immutable applied filter snapshot", () => {
    const filters = createBibleKnowledgeFilterForm();
    filters.query = "  Paul  ";
    filters.locale = "  en  ";
    const snapshot = bibleKnowledgeFilterSnapshot(filters);

    filters.query = "Peter";

    expect(snapshot.query).toBe("Paul");
    expect(snapshot.locale).toBe("en");
    expect(snapshot.limit).toBe(50);
    expect(sameBibleKnowledgeFilters(snapshot, { ...snapshot })).toBe(true);
  });

  test("cleans editor content into a canonical create payload", () => {
    const form = createBibleKnowledgeEditorForm();
    form.id = " paul ";
    form.name = " Paul ";
    form.category = " person ";
    form.aliasesText = "Saul, Apostle\nPaul";
    form.sections = [
      { type: " overview ", title: " Life ", body: " Called by Christ " },
      { type: "empty", title: "Empty", body: " " }
    ];
    form.verseNames = [
      { verseId: "act.9.1", names: " Saul ，扫罗" },
      { verseId: "act.9.1", names: "Saul, the man" },
      { verseId: "", names: " " }
    ];

    const payload = bibleKnowledgeUpsertPayload(
      form,
      { locale: "en", translationId: "web" }
    );

    expect(payload.id).toBe("paul");
    expect(payload.aliases).toEqual(["Saul", "Apostle", "Paul"]);
    expect(payload.sections).toEqual([
      { type: "overview", title: "Life", body: "Called by Christ" }
    ]);
    expect(payload.verseAliases).toEqual({ "act.9.1": ["Saul", "扫罗", "the man"] });
  });

  test("requires the full canonical key before an async result targets the editor", () => {
    const entity = {
      id: "paul",
      locale: "en",
      translationId: "web"
    } as BibleKnowledgeEntity;
    const command = bibleKnowledgeEditorContext(entity, {
      locale: "en",
      translationId: "web"
    });
    const otherTranslation = bibleKnowledgeEditorContext(
      { ...entity, translationId: "cuvs" },
      { locale: "en", translationId: "web" }
    );

    expect(sameBibleKnowledgeEditorContext(command, command)).toBe(true);
    expect(
      sameBibleKnowledgeEditorContext(otherTranslation, command)
    ).toBe(false);
  });

  test("shows the names of a verse as they are kept, and asks for what a row lacks", () => {
    const form = createBibleKnowledgeEditorForm();
    fillBibleKnowledgeEditorForm(form, {
      id: "paul",
      name: "Paul",
      category: "apostle",
      sections: [],
      aliases: [],
      verseAliases: { "act.9.1": ["Saul", "Paul"] }
    } as unknown as BibleKnowledgeEntity);
    expect(form.verseNames).toEqual([{ verseId: "act.9.1", names: "Saul, Paul" }]);

    const problems = (verseId: string, names: string) =>
      bibleKnowledgeVerseNamesProblems({ verseId, names }, (key) => key);
    expect(problems("act.9.1", "Saul")).toEqual({ verseId: null, names: null });
    expect(problems("", "")).toEqual({ verseId: null, names: null });
    expect(problems("", "Saul")).toEqual({ verseId: "form.choose", names: null });
    expect(problems("Acts 9:1", "Saul").verseId).toBe("form.choose");
    expect(problems("act.9.1", " , ")).toEqual({ verseId: null, names: "form.required" });

    form.verseNames.push({ verseId: "", names: "Saul" });
    expect(bibleKnowledgeEntityProblems(form, (key) => key).verseNames).toBe("form.required");
  });
});
