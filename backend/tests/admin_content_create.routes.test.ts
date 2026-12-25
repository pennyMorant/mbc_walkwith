import { randomUUID } from "node:crypto";
import {
  lifePostListResponseSchema,
  lifePostSchema,
  readingPlanListResponseSchema,
  readingPlanSchema,
  sermonDiscussionGuideListResponseSchema,
  sermonDiscussionGuideSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  auditRowsFor,
  idempotencyConflict
} from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type Json = Record<string, unknown>;
type ContentCreate = {
  content: string;
  url: string;
  schema: z.ZodTypeAny;
  listSchema: z.ZodTypeAny;
  request: Json;
  // The same request spelled another way.
  respelled: Json;
  // Each asks for something else.
  changes: Json[];
  edit: { headers?: Record<string, string>; payload: Json };
  evidence: (id: string) => Json;
  audit: { action: string; resourceType: string };
};

const title = "Synthetic Submission";
const creates: ContentCreate[] = [
  {
    content: "a Life post",
    url: "/v1/admin/life-posts",
    schema: lifePostSchema,
    listSchema: lifePostListResponseSchema,
    request: {
      title,
      type: "event",
      body: "Synthetic body.",
      startsAt: "2031-03-01T18:00:00.000Z"
    },
    respelled: {
      startsAt: "2031-03-01T18:00:00Z",
      endsAt: null,
      imageMediaId: null,
      ctaLabel: " ",
      status: "draft"
    },
    changes: [
      { title: "Synthetic Other" },
      { body: "Another body." },
      { startsAt: "2031-03-08T18:00:00.000Z" },
      { ctaLabel: "Open" },
      { registrationEnabled: true },
      { status: "needs_review" }
    ],
    edit: {
      headers: { "x-life-post-revision": "0" },
      payload: { body: "Edited after the first answer." }
    },
    evidence: (lifePostId) => ({ lifePostId }),
    audit: { action: "life_post.create", resourceType: "life_post" }
  },
  {
    content: "a reading plan",
    url: "/v1/admin/reading-plans",
    schema: readingPlanSchema,
    listSchema: readingPlanListResponseSchema,
    request: { title, description: "Synthetic plan.", durationDays: 3 },
    respelled: { title: ` ${title} `, status: "draft", locale: "zh-Hans" },
    changes: [
      { title: "Synthetic Other" },
      { description: "Another plan." },
      { durationDays: 4 },
      { visibility: "members" },
      { locale: "en" }
    ],
    edit: { payload: { description: "Edited after the first answer." } },
    evidence: (planId) => ({ planId }),
    audit: { action: "reading_plan.create", resourceType: "reading_plan" }
  },
  {
    content: "a sermon discussion guide",
    url: "/v1/admin/sermon-discussion-guides",
    schema: sermonDiscussionGuideSchema,
    listSchema: sermonDiscussionGuideListResponseSchema,
    request: {
      title,
      sermonId: "sermon-romans-hope",
      summary: "Synthetic guide.",
      questions: [
        { id: "q1", type: "application", prompt: "What next?", sort: 0 }
      ]
    },
    respelled: { title: ` ${title} `, audienceId: " ", prayerPrompts: [] },
    changes: [
      { title: "Synthetic Other" },
      { summary: "Another guide." },
      { status: "review" },
      { prayerPrompts: ["Synthetic prayer."] },
      {
        questions: [
          { id: "q1", type: "application", prompt: "Who else?", sort: 0 }
        ]
      }
    ],
    edit: {
      payload: { expectedRevision: 0, summary: "Edited after the first answer." }
    },
    evidence: (guideId) => ({ guideId }),
    audit: {
      action: "sermon_discussion_guide.create",
      resourceType: "sermon_discussion_guide"
    }
  }
];

/**
 * Each create carries the form submission's clientRequestId: sending it
 * again after a lost answer returns the record it created instead of
 * creating a second one.
 */
describe.each(creates)("creating $content", (create) => {
  it("answers a retried submission with the record it created, once and audited once", async () => {
    const admin = await adminApp(create);
    const clientRequestId = randomUUID();
    const request = { clientRequestId, ...create.request };

    const first = await admin.send(request);
    expect(first.statusCode).toBe(200);
    const created: { id: string } = expectResponseData(
      first,
      create.schema,
      "create"
    );
    expect(first.body).not.toContain(clientRequestId);
    expect(first.body).not.toContain("clientRequest");
    const retried = await admin.send({
      ...request,
      ...create.respelled,
      clientRequestId: clientRequestId.toUpperCase()
    });
    expect(retried.statusCode).toBe(200);
    expect(retried.json().data).toEqual(first.json().data);

    // A retry after the record was edited returns it as it is now.
    const edited = await admin.inject("PATCH", `${create.url}/${created.id}`, {
      payload: create.edit.payload,
      headers: create.edit.headers ?? {}
    });
    expect(edited.statusCode).toBe(200);
    const afterEdit = await admin.send(request);
    expect(afterEdit.statusCode).toBe(200);
    expect(afterEdit.json().data).toEqual(edited.json().data);

    expect(await admin.titled(title)).toEqual([created.id]);
    const audits = await admin.audits();
    expect(audits.map((row) => row.resourceId)).toEqual([created.id]);
    expect(JSON.stringify(audits)).not.toContain(clientRequestId);
    await admin.close();
  });

  it("creates one record for copies in flight at once", async () => {
    const admin = await adminApp(create);
    const request = { clientRequestId: randomUUID(), ...create.request };

    const answers = await Promise.all(
      Array.from({ length: 4 }, () => admin.send(request))
    );
    const ids = answers.map((answer) => {
      expect(answer.statusCode).toBe(200);
      return answer.json().data.id as string;
    });

    expect(new Set(ids).size).toBe(1);
    expect(await admin.titled(title)).toEqual([ids[0]]);
    expect(await admin.audits()).toHaveLength(1);
    await admin.close();
  });

  it("refuses the same submission id with another request and changes nothing", async () => {
    const admin = await adminApp(create);
    const request = { clientRequestId: randomUUID(), ...create.request };
    const { id } = (await admin.send(request)).json().data as { id: string };

    for (const change of create.changes) {
      const refused = await admin.send({ ...request, ...change });
      expect(refused.statusCode, JSON.stringify(change)).toBe(409);
      expect(refused.json().error).toMatchObject(
        idempotencyConflict(create.evidence(id))
      );
    }

    expect(await admin.titled(title)).toEqual([id]);
    expect(await admin.titled("Synthetic Other")).toEqual([]);
    expect(await admin.audits()).toHaveLength(1);
    await admin.close();
  });

  it("creates a record for each new submission id and requires one", async () => {
    const admin = await adminApp(create);
    const ids = [];
    for (let submission = 0; submission < 2; submission += 1) {
      const response = await admin.send({
        clientRequestId: randomUUID(),
        ...create.request
      });
      expect(response.statusCode).toBe(200);
      ids.push(response.json().data.id as string);
    }
    for (const clientRequestId of [undefined, "not-a-uuid"]) {
      const refused = await admin.send({ clientRequestId, ...create.request });
      expect(refused.statusCode).toBe(400);
      expect(refused.json().error).toMatchObject({ code: "validation_failed" });
    }

    expect((await admin.titled(title)).sort()).toEqual(ids.sort());
    await admin.close();
  });
});

async function adminApp({ url, listSchema, audit }: ContentCreate) {
  const { app, close } = await buildTestApp();
  const { accessToken } = await login(app);
  const inject = (
    method: "GET" | "PATCH" | "POST",
    path: string,
    options: { payload?: Json; headers?: Record<string, string> } = {}
  ) =>
    app.inject({
      method,
      url: path,
      headers: { authorization: `Bearer ${accessToken}`, ...options.headers },
      ...(options.payload ? { payload: options.payload } : {})
    });
  return {
    close,
    inject,
    send: (payload: Json) => inject("POST", url, { payload }),
    titled: async (wanted: string) => {
      const list: { items: { id: string; title: string }[] } =
        expectResponseData(
          await inject("GET", `${url}?limit=100`),
          listSchema,
          "admin list"
        );
      return list.items
        .filter((item) => item.title === wanted)
        .map((item) => item.id);
    },
    audits: () =>
      auditRowsFor(app, accessToken, audit.action, audit.resourceType)
  };
}
