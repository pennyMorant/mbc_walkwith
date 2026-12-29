import { describe, expect, test } from "bun:test";

import "./support/english_copy";
import { useConfirmAction, withNames } from "../src/core/ui/use_confirm_action";

const root = new URL("../src/features/", import.meta.url).pathname;

describe("asking before an action takes something away", () => {
  test("runs the action once, and only after the answer", () => {
    const confirm = useConfirmAction();
    let runs = 0;
    const ask = () =>
      confirm.ask({
        title: "Delete?",
        message: "Gone.",
        confirmLabel: "Delete",
        action: () => (runs += 1)
      });

    ask();
    expect([confirm.open.value, runs]).toEqual([true, 0]);
    confirm.open.value = false;
    confirm.confirm();
    expect(runs).toBe(0);

    ask();
    confirm.confirm();
    confirm.confirm();
    expect([confirm.open.value, runs]).toEqual([false, 1]);
  });

  test("puts a name in as written", () => {
    expect(withNames("Delete “{name}”? {other}", { name: "$& {x}" })).toBe(
      "Delete “$& {x}”? {other}"
    );
  });

  test.each([
    ["sermons/components/SermonEditorActions.vue", 2],
    ["sermons/components/SermonAudioField.vue", 1],
    ["bible-knowledge/components/BibleKnowledgeEntityEditor.vue", 1],
    ["courses/components/CourseEnrollmentActions.vue", 2],
    ["serving/components/ServingAssignmentResults.vue", 1]
  ])("%s asks first", async (path, questions) => {
    const source = await Bun.file(root + path).text();
    expect(source.match(/confirm\.ask\(/g)).toHaveLength(questions);
    expect(source).toContain('<AdminConfirmAction :confirm="confirm" />');
    expect(source).not.toMatch(
      /@click="\$?emit\('(delete|archive|deleteAudio|hideResponse)'|@click="[^"]*'(cancelled|completed)'\)"/
    );
  });
});
