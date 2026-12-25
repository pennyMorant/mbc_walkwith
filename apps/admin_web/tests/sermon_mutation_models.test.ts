import { describe, expect, test } from "bun:test";

import {
  finishManualSermonCreate,
  isManualSermonCreateViewCurrent,
  isCurrentSermonIntent,
  manualSermonCreateIntent,
  sameManualSermonCreateIntent,
  sameSermonUpdateIntent,
  sermonCommandIntent,
  sermonMutationTargetsSelection,
  sermonUpdateIntent,
  type ManualSermonFormValues
} from "../src/features/sermons/sermon_mutation_models";

describe("sermon mutation models", () => {
  test("keeps one draft submission id through retries and makes a new one after a draft is created", () => {
    const form = manualForm();
    const view = { selectedSermonId: null, detailDrawerOpen: false, createDrawerOpen: true };
    const sent = manualSermonCreateIntent(form, view);
    expect(sent.draft.clientRequestId).toBe(form.clientRequestId);

    // Creating again after a failure or a lost answer sends the same id,
    // even with an edited title: the backend then refuses instead of
    // creating a second draft.
    form.title = "Grace and Truth, part two";
    const retried = manualSermonCreateIntent(form, view);
    expect(retried.draft.clientRequestId).toBe(sent.draft.clientRequestId);

    // Created while the admin kept editing: the edits stay, the next
    // create is a new submission.
    let resets = 0;
    finishManualSermonCreate(form, sent, () => (resets += 1));
    expect(resets).toBe(0);
    expect(form.title).toBe("Grace and Truth, part two");
    expect(form.clientRequestId).toMatch(uuid);
    expect(form.clientRequestId).not.toBe(sent.draft.clientRequestId);

    // Created as sent: the form is reset, which renews the id itself.
    const unchanged = manualForm();
    const created = manualSermonCreateIntent(unchanged, view);
    finishManualSermonCreate(unchanged, created, () => {
      resets += 1;
      unchanged.clientRequestId = "reset-id";
    });
    expect(resets).toBe(1);
    expect(unchanged.clientRequestId).toBe("reset-id");
  });

  test("snapshots the complete manual draft before asynchronous creation", () => {
    const form = manualForm();
    const intent = manualSermonCreateIntent(form, {
      selectedSermonId: "sermon-open",
      detailDrawerOpen: false,
      createDrawerOpen: true
    });

    form.title = "A newer draft";
    form.transcriptText = "A newer manuscript";

    expect(intent.draft.title).toBe("Grace and Truth");
    expect(intent.draft.transcript?.text).toBe("Reviewed manuscript");
    expect(intent.draft.reviewMarkdown).toBe("Reviewed");
    expect(sameManualSermonCreateIntent(form, intent)).toBeFalse();
    const shown = { detailDrawerOpen: false, createDrawerOpen: true };
    expect(isManualSermonCreateViewCurrent(null, shown, form.clientRequestId, intent)).toBeFalse();
    expect(
      isManualSermonCreateViewCurrent(
        { id: "sermon-open" },
        shown,
        form.clientRequestId,
        intent
      )
    ).toBeTrue();
  });

  test("opens the new draft only while the create drawer is still open", () => {
    const form = manualForm();
    const intent = manualSermonCreateIntent(form, {
      selectedSermonId: null,
      detailDrawerOpen: false,
      createDrawerOpen: true
    });

    expect(
      isManualSermonCreateViewCurrent(
        null,
        { detailDrawerOpen: false, createDrawerOpen: true },
        form.clientRequestId,
        intent
      )
    ).toBeTrue();
    // Closed while the draft was being created: the admin stays on the list.
    expect(
      isManualSermonCreateViewCurrent(
        null,
        { detailDrawerOpen: false, createDrawerOpen: false },
        form.clientRequestId,
        intent
      )
    ).toBeFalse();
    // Cancelled, then began another draft in the same drawer.
    expect(
      isManualSermonCreateViewCurrent(
        null,
        { detailDrawerOpen: false, createDrawerOpen: true },
        "another-submission",
        intent
      )
    ).toBeFalse();
    // Opened a sermon instead.
    expect(
      isManualSermonCreateViewCurrent(
        { id: "sermon-2" },
        { detailDrawerOpen: true, createDrawerOpen: false },
        form.clientRequestId,
        intent
      )
    ).toBeFalse();
  });

  test("matches editor results only to the active unchanged resource", () => {
    const selected = { id: "sermon-1", revision: 3 };
    const payload = { title: "Submitted title", topics: ["Grace"] };
    const intent = sermonUpdateIntent("sermon-1", 3, payload);

    expect(sameSermonUpdateIntent(selected, payload, intent)).toBeTrue();
    expect(
      sameSermonUpdateIntent(selected, { ...payload, title: "New edit" }, intent)
    ).toBeFalse();
    expect(
      sameSermonUpdateIntent({ ...selected, revision: 4 }, payload, intent)
    ).toBeFalse();
    expect(
      isCurrentSermonIntent(selected, sermonCommandIntent("sermon-1", 3))
    ).toBeTrue();
    expect(
      isCurrentSermonIntent(selected, sermonCommandIntent("sermon-2", 3))
    ).toBeFalse();
    expect(
      isCurrentSermonIntent(selected, sermonCommandIntent("sermon-1", 2))
    ).toBeFalse();
  });

  test("scopes mutation feedback to the selected sermon revision", () => {
    const selected = { id: "sermon-1", revision: 3 };

    expect(sermonMutationTargetsSelection(selected, "sermon-1")).toBeTrue();
    expect(
      sermonMutationTargetsSelection(selected, {
        sermonId: "sermon-1",
        revision: 3
      })
    ).toBeTrue();
    expect(
      sermonMutationTargetsSelection(selected, {
        sermonId: "sermon-1",
        revision: 2
      })
    ).toBeFalse();
    expect(
      sermonMutationTargetsSelection(selected, {
        sermonId: "sermon-2",
        revision: 3
      })
    ).toBeFalse();
  });
});

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function manualForm(): ManualSermonFormValues {
  return {
    clientRequestId: crypto.randomUUID(),
    sourceLocale: "en",
    title: " Grace and Truth ",
    speaker: " Pastor Chen ",
    sermonDate: "2026-07-12",
    series: " John ",
    topics: [" Grace "],
    primaryReference: " John 1:14 ",
    summary: " Sunday sermon ",
    transcriptText: " Reviewed manuscript ",
    transcriptSource: " manuscript.md ",
    reviewMarkdown: " Reviewed "
  };
}
