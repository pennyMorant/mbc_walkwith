import { randomUUID } from "node:crypto";
import { sermonListResponseSchema, sermonSchema } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import {
  auditRowsFor,
  idempotencyConflict
} from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

/**
 * A sermon draft an admin creates carries the form submission's
 * clientRequestId: sending it again after a lost answer returns the draft
 * it created instead of creating a second one.
 */
describe("admin sermon draft create", () => {
  it("answers a retried submission with the draft it created, once and audited once", async () => {
    const { app, close, token } = await adminApp();
    const clientRequestId = randomUUID();
    const draft = {
      clientRequestId,
      title: "Synthetic Retried Draft",
      speaker: "Synthetic Pastor",
      sermonDate: "2026-07-12",
      topics: ["Hope"],
      transcript: { text: "Synthetic manuscript.", source: "manual" }
    };

    const first = await createDraft(app, token, draft);
    expect(first.statusCode).toBe(200);
    const created = expectResponseData(first, sermonSchema, "sermon draft");
    const retried = await createDraft(app, token, {
      ...draft,
      clientRequestId: clientRequestId.toUpperCase(),
      sourceLocale: "zh-Hans"
    });
    expect(retried.statusCode).toBe(200);
    expect(expectResponseData(retried, sermonSchema, "sermon retry")).toEqual(
      created
    );

    // A retry after the draft was edited returns it as it is now.
    const edited = await app.inject({
      method: "PATCH",
      url: `/v1/admin/sermons/${created.id}`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-sermon-revision": "0"
      },
      payload: { summary: "Edited after the first answer." }
    });
    expect(edited.statusCode).toBe(200);
    const afterEdit = await createDraft(app, token, draft);
    expect(afterEdit.statusCode).toBe(200);
    expect(afterEdit.json().data).toMatchObject({
      id: created.id,
      revision: 1,
      summary: "Edited after the first answer."
    });

    expect(await draftsTitled(app, token, draft.title)).toEqual([created.id]);
    expect(await draftAudits(app, token, created.id)).toHaveLength(1);
    await close();
  });

  it("refuses the same submission id with another draft and changes nothing", async () => {
    const { app, close, token } = await adminApp();
    const clientRequestId = randomUUID();
    const draft = {
      clientRequestId,
      title: "Synthetic Conflicting Draft",
      speaker: "Synthetic Pastor",
      sermonDate: "2026-07-12"
    };
    const created = expectResponseData(
      await createDraft(app, token, draft),
      sermonSchema,
      "sermon draft"
    );

    for (const changed of [
      { title: "Synthetic Other Draft" },
      { sermonDate: "2026-07-19" },
      { sourceLocale: "en" },
      { summary: "An added summary." },
      { transcript: { text: "Another manuscript.", source: "manual" } }
    ]) {
      const refused = await createDraft(app, token, { ...draft, ...changed });
      expect(refused.statusCode, JSON.stringify(changed)).toBe(409);
      expect(refused.json().error).toMatchObject(
        idempotencyConflict({ sermonId: created.id })
      );
    }

    expect(await draftsTitled(app, token, draft.title)).toEqual([created.id]);
    expect(await draftsTitled(app, token, "Synthetic Other Draft")).toEqual([]);
    expect(await draftAudits(app, token, created.id)).toHaveLength(1);
    await close();
  });

  it("creates a draft for each new submission id and requires one", async () => {
    const { app, close, token } = await adminApp();
    const draft = {
      title: "Synthetic Twice Draft",
      speaker: "Synthetic Pastor",
      sermonDate: "2026-07-12"
    };

    const first = await createDraft(app, token, {
      ...draft,
      clientRequestId: randomUUID()
    });
    const second = await createDraft(app, token, {
      ...draft,
      clientRequestId: randomUUID()
    });
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    for (const clientRequestId of [undefined, "not-a-uuid"]) {
      const response = await createDraft(app, token, {
        ...draft,
        clientRequestId
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({ code: "validation_failed" });
    }

    expect((await draftsTitled(app, token, draft.title)).sort()).toEqual(
      [first.json().data.id, second.json().data.id].sort()
    );
    await close();
  });
});

async function adminApp() {
  const harness = await buildTestApp();
  const { accessToken } = await login(harness.app);
  return { app: harness.app, close: harness.close, token: accessToken };
}

function createDraft(
  app: TestApp,
  token: string,
  payload: Record<string, unknown>
) {
  return app.inject({
    method: "POST",
    url: "/v1/admin/sermons/local-drafts",
    headers: { authorization: `Bearer ${token}` },
    payload
  });
}

async function draftsTitled(app: TestApp, token: string, title: string) {
  const sermons = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/sermons?status=draft&limit=100&query=${encodeURIComponent(title)}`,
      headers: { authorization: `Bearer ${token}` }
    }),
    sermonListResponseSchema,
    "admin sermons"
  ).items;
  return sermons
    .filter((sermon) => sermon.title === title)
    .map((sermon) => sermon.id);
}

async function draftAudits(app: TestApp, token: string, sermonId: string) {
  const rows = await auditRowsFor(
    app,
    token,
    "sermon.create_local_draft",
    "sermon"
  );
  return rows.filter((row) => row.resourceId === sermonId);
}
