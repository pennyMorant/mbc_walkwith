import { auditLogListResponseSchema } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { sermonDiscussionResponseCreateRecord } from "../src/modules/sermon-discussion-guides/sermon_discussion_response_client_request.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemorySermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/in-memory-sermon-discussion-guide.repository.js";
import {
  sermonDiscussionGuideCreateAudit,
  sermonDiscussionResponseHideAudit
} from "../src/modules/sermon-discussion-guides/sermon_discussion_guide_audit.js";
import { newClientRequest } from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type Method = "GET" | "POST" | "PATCH" | "DELETE";
type Call = { method: Method; url: string; payload?: Record<string, unknown> };

type AuditedChange = {
  action: string;
  resourceType: string;
  // Whether the row also holds the resource as the change found it.
  hasBefore?: boolean;
  // Makes what the change needs and returns its id.
  prepare: (send: Send) => Promise<string>;
  change: (id: string) => Call;
  // Every read whose answer the change alters.
  reads: (id: string) => string[];
};

type Send = (call: Call) => Promise<{ id: string }>;

const secret = "Synthetic private text kept out of audit rows.";
const day = {
  dayNumber: 1,
  title: "Day 1",
  references: [
    {
      bookId: "john",
      chapter: 3,
      startVerse: 1,
      endVerse: 3,
      referenceLabel: "John 3:1-3"
    }
  ]
};
const entityQuery = "locale=en&translationId=web";

const newcomer = (send: Send) =>
  send({
    method: "POST",
    url: "/v1/newcomers",
    payload: {
      clientRequestId: randomUUID(),
      displayName: "Synthetic Friend",
      email: "synthetic.friend@example.com",
      interest: secret
    }
  }).then(({ id }) => id);

const draftPlan = (send: Send) =>
  send({
    method: "POST",
    url: "/v1/admin/reading-plans",
    payload: { clientRequestId: randomUUID(), title: "Synthetic plan", durationDays: 1 }
  }).then(({ id }) => id);

const publishedPlan = async (send: Send) => {
  const id = await draftPlan(send);
  await send({
    method: "POST",
    url: `/v1/admin/reading-plans/${id}/days`,
    payload: day
  });
  await send({
    method: "PATCH",
    url: `/v1/admin/reading-plans/${id}`,
    payload: { status: "published" }
  });
  return id;
};

const guidePayload = {
  sermonId: "sermon-romans-hope",
  title: "Synthetic guide",
  status: "review",
  audienceType: "public",
  prayerPrompts: ["Synthetic prayer."]
};

const guide = (send: Send) =>
  send({
    method: "POST",
    url: "/v1/admin/sermon-discussion-guides",
    payload: { clientRequestId: randomUUID(), ...guidePayload }
  }).then(({ id }) => id);

const verseNote = (send: Send) =>
  send({
    method: "POST",
    url: "/v1/bible/verse-notes",
    payload: {
      clientRequestId: randomUUID(),
      verseId: "rom.8.28",
      bookId: "rom",
      chapter: 8,
      verse: 28,
      content: secret
    }
  }).then(({ id }) => id);

const newcomerReads = (id: string) => [
  `/v1/admin/newcomers/${id}`,
  `/v1/admin/newcomers/${id}/follow-ups`
];
const planReads = (id: string) => [
  "/v1/admin/reading-plans?limit=100",
  `/v1/admin/reading-plans/${id}/days`
];
const guideReads = () => ["/v1/admin/sermon-discussion-guides?limit=100"];
const noteReads = () => ["/v1/admin/bible/verse-notes?limit=100"];
const entityReads = () => [`/v1/admin/bible-knowledge?${entityQuery}`];
const nothing = async () => "";

const auditedChanges: AuditedChange[] = [
  {
    action: "newcomer.update",
    resourceType: "newcomer",
    hasBefore: true,
    prepare: newcomer,
    change: (id) => ({
      method: "PATCH",
      url: `/v1/admin/newcomers/${id}`,
      payload: { status: "assigned", assigneeName: "Synthetic Assignee" }
    }),
    reads: newcomerReads
  },
  {
    // Also moves the newcomer from new to contacted.
    action: "newcomer.follow_up.create",
    resourceType: "newcomer_follow_up",
    prepare: newcomer,
    change: (id) => ({
      method: "POST",
      url: `/v1/admin/newcomers/${id}/follow-ups`,
      payload: {
        clientRequestId: randomUUID(),
        note: secret,
        status: "completed"
      }
    }),
    reads: newcomerReads
  },
  {
    action: "reading_plan.create",
    resourceType: "reading_plan",
    prepare: nothing,
    change: () => ({
      method: "POST",
      url: "/v1/admin/reading-plans",
      payload: { clientRequestId: randomUUID(), title: "Synthetic plan", description: secret, durationDays: 1 }
    }),
    reads: () => ["/v1/admin/reading-plans?limit=100"]
  },
  {
    action: "reading_plan.update",
    resourceType: "reading_plan",
    prepare: draftPlan,
    change: (id) => ({
      method: "PATCH",
      url: `/v1/admin/reading-plans/${id}`,
      payload: { title: "Synthetic plan, renamed" }
    }),
    reads: planReads
  },
  {
    action: "reading_plan.day.upsert",
    resourceType: "reading_plan_day",
    prepare: draftPlan,
    change: (id) => ({
      method: "POST",
      url: `/v1/admin/reading-plans/${id}/days`,
      payload: day
    }),
    reads: planReads
  },
  {
    action: "reading_plan.assignment.create",
    resourceType: "reading_plan_assignment",
    prepare: publishedPlan,
    change: (id) => ({
      method: "POST",
      url: "/v1/admin/reading-plans/assignments",
      payload: { planId: id, userType: "external", userId: "ext_synthetic" }
    }),
    reads: () => ["/v1/admin/reading-plans/assignments?limit=100"]
  },
  {
    action: "sermon_discussion_guide.create",
    resourceType: "sermon_discussion_guide",
    prepare: nothing,
    change: () => ({
      method: "POST",
      url: "/v1/admin/sermon-discussion-guides",
      payload: { clientRequestId: randomUUID(), ...guidePayload, summary: secret }
    }),
    reads: guideReads
  },
  {
    action: "sermon_discussion_guide.publish",
    resourceType: "sermon_discussion_guide",
    prepare: guide,
    change: (id) => ({
      method: "PATCH",
      url: `/v1/admin/sermon-discussion-guides/${id}`,
      payload: { status: "published", expectedRevision: 0 }
    }),
    reads: guideReads
  },
  {
    action: "bible_knowledge.create",
    resourceType: "bible_knowledge",
    prepare: nothing,
    change: () => ({
      method: "POST",
      url: "/v1/admin/bible-knowledge",
      payload: {
        id: "synthetic-place",
        type: "place",
        locale: "en",
        translationId: "web",
        name: "Synthetic Place",
        category: "Synthetic",
        summary: "Synthetic summary.",
        description: "Synthetic description.",
        sections: [],
        aliases: [],
        verseAliases: {},
        status: "draft"
      }
    }),
    reads: entityReads
  },
  {
    action: "bible_knowledge.update",
    resourceType: "bible_knowledge",
    hasBefore: true,
    prepare: async () => "jerusalem",
    change: (id) => ({
      method: "PATCH",
      url: `/v1/admin/bible-knowledge/${id}?${entityQuery}`,
      payload: { summary: "Synthetic summary, edited." }
    }),
    reads: entityReads
  },
  {
    action: "bible_knowledge.delete",
    resourceType: "bible_knowledge",
    hasBefore: true,
    prepare: async () => "jerusalem",
    change: (id) => ({
      method: "DELETE",
      url: `/v1/admin/bible-knowledge/${id}?${entityQuery}`
    }),
    reads: entityReads
  },
  {
    action: "bible_verse_note.hide",
    resourceType: "bible_verse_note",
    prepare: verseNote,
    change: (id) => ({
      method: "PATCH",
      url: `/v1/admin/bible/verse-notes/${id}/hide`,
      payload: { hiddenReason: "Synthetic reason" }
    }),
    reads: noteReads
  },
  {
    action: "bible_verse_note.restore",
    resourceType: "bible_verse_note",
    prepare: async (send) => {
      const id = await verseNote(send);
      await send({
        method: "PATCH",
        url: `/v1/admin/bible/verse-notes/${id}/hide`,
        payload: {}
      });
      return id;
    },
    change: (id) => ({
      method: "PATCH",
      url: `/v1/admin/bible/verse-notes/${id}/restore`
    }),
    reads: noteReads
  }
];

/**
 * An admin change to newcomers, reading plans, discussion guides, Bible
 * knowledge or verse notes and its audit row commit together: when the
 * audit write fails the request answers a retryable 500 and nothing
 * changed, and the retry makes the change once and audits it once.
 */
describe("content audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $action back with its failed audit and audits the retry once",
    async ({ action, resourceType, hasBefore, prepare, change, reads }) => {
      const harness = await buildTestApp();
      try {
        const { app } = harness;
        const { accessToken } = await login(app);
        const inject = (call: Call) => request(app, accessToken, call);
        const id = await prepare(async (call) => {
          const response = await inject(call);
          expect(response.statusCode, response.body).toBe(200);
          return response.json().data;
        });
        const state = async () =>
          Promise.all(
            reads(id).map(
              async (url) => (await inject({ method: "GET", url })).json().data
            )
          );
        const before = await state();

        const auditWrite = vi
          .spyOn(InMemoryAuditRepository.prototype, "record")
          .mockRejectedValueOnce(new Error("audit store unavailable"));
        const failed = await inject(change(id));
        auditWrite.mockRestore();
        expect(failed.statusCode).toBe(500);
        expect(failed.json().error).toMatchObject({ retryable: true });
        expect(await state()).toEqual(before);

        const retried = await inject(change(id));
        expect(retried.statusCode, retried.body).toBe(200);
        expect(await state()).not.toEqual(before);
        const audits = expectResponseData(
          await inject({
            method: "GET",
            url: `/v1/admin/audit-logs?resourceType=${resourceType}&limit=100`
          }),
          auditLogListResponseSchema,
          `${resourceType} audit`
        ).items;
        const rows = audits.filter((row) => row.action === action);
        expect(rows).toHaveLength(1);
        expect(rows[0]!.actorUserId).toEqual(expect.any(String));
        expect(rows[0]!.beforeJson !== null).toBe(hasBefore ?? false);
        expect(JSON.stringify(audits)).not.toContain(secret);
      } finally {
        await harness.close();
      }
    }
  );

  it("audits a newcomer's move to contacted beside the follow-up, all or none", async () => {
    const harness = await buildTestApp();
    try {
      const { app } = harness;
      const { accessToken } = await login(app);
      const inject = (call: Call) => request(app, accessToken, call);
      const id = await newcomer(async (call) => (await inject(call)).json().data);
      const followUp = (): Call => ({
        method: "POST",
        url: `/v1/admin/newcomers/${id}/follow-ups`,
        payload: {
          clientRequestId: randomUUID(),
          note: secret,
          status: "completed"
        }
      });
      const moves = async () => {
        const audits = await inject({
          method: "GET",
          url: `/v1/admin/audit-logs?resourceType=newcomer&resourceId=${id}&limit=20`
        });
        return expectResponseData(
          audits,
          auditLogListResponseSchema,
          "newcomer audit"
        ).items.filter((row) => row.action === "newcomer.update");
      };
      const status = async () =>
        (await inject({ method: "GET", url: `/v1/admin/newcomers/${id}` })).json()
          .data.status;

      // The second row fails: the first must not stay.
      const record = InMemoryAuditRepository.prototype.record;
      let writes = 0;
      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockImplementation(async function (
          this: InMemoryAuditRepository,
          row
        ) {
          writes += 1;
          if (writes === 2) {
            throw new Error("audit store unavailable");
          }
          return record.call(this, row);
        });
      expect((await inject(followUp())).statusCode).toBe(500);
      auditWrite.mockRestore();
      expect(await status()).toBe("new");
      expect(await moves()).toEqual([]);

      expect((await inject(followUp())).statusCode).toBe(200);
      expect(await status()).toBe("contacted");
      // Another completed follow-up moves nothing, and audits no move.
      expect((await inject(followUp())).statusCode).toBe(200);
      const rows = await moves();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        beforeJson: { status: "new" },
        afterJson: { status: "contacted" }
      });
    } finally {
      await harness.close();
    }
  });

  it("refuses a Bible knowledge entry whose key is taken", async () => {
    const harness = await buildTestApp();
    try {
      const { app } = harness;
      const { accessToken } = await login(app);
      const inject = (call: Call) => request(app, accessToken, call);
      const list = async () =>
        (await inject({ method: "GET", url: entityReads()[0]! })).json().data;
      const before = await list();
      const refused = await inject({
        method: "POST",
        url: "/v1/admin/bible-knowledge",
        payload: {
          ...before.items.find((item: { id: string }) => item.id === "jesus"),
          name: "Overwritten"
        }
      });
      expect(refused.statusCode).toBe(409);
      expect(refused.json().error).toMatchObject({
        code: "bible_knowledge_already_exists",
        category: "state_conflict",
        retryable: false,
        evidence: { entityId: "jesus", locale: "en", translationId: "web" }
      });
      expect(await list()).toEqual(before);
      const audits = await inject({
        method: "GET",
        url: "/v1/admin/audit-logs?resourceType=bible_knowledge&limit=20"
      });
      expect(audits.json().data.items).toEqual([]);
    } finally {
      await harness.close();
    }
  });

  it("audits nothing when someone already has the plan open", async () => {
    const harness = await buildTestApp();
    try {
      const { app } = harness;
      const { accessToken } = await login(app);
      const inject = (call: Call) => request(app, accessToken, call);
      const planId = await publishedPlan(async (call) =>
        (await inject(call)).json().data
      );
      const assign: Call = {
        method: "POST",
        url: "/v1/admin/reading-plans/assignments",
        payload: { planId, userType: "external", userId: "ext_synthetic" }
      };
      const first = (await inject(assign)).json().data;
      const again = (await inject(assign)).json().data;
      expect(again.id).toBe(first.id);
      const audits = await inject({
        method: "GET",
        url: "/v1/admin/audit-logs?resourceType=reading_plan_assignment&limit=20"
      });
      expect(audits.json().data.items).toHaveLength(1);
    } finally {
      await harness.close();
    }
  });

  // The API saves private responses only, so the shared one is made here.
  it("rolls a response's hiding back with its failed audit", async () => {
    const audit = new InMemoryAuditRepository();
    const guides = new InMemorySermonDiscussionGuideRepository(audit);
    const { value: created } = await guides.createGuide(
      {
        sermonId: "sermon-romans-hope",
        sourceLocale: "en",
        title: "Synthetic guide",
        summary: "",
        status: "published",
        audienceType: "public",
        audienceId: null,
        questions: [],
        actionSteps: [],
        prayerPrompts: [],
        generatedMetadata: {}
      },
      newClientRequest(),
      () => undefined,
      (saved) => sermonDiscussionGuideCreateAudit(null, saved)
    );
    const response = await guides.createResponse(
      sermonDiscussionResponseCreateRecord(
        created.id,
        { userType: "external", userId: "ext_synthetic" },
        {
          clientRequestId: randomUUID(),
          status: "shared_with_group",
          content: secret
        }
      ),
      () => undefined
    );
    const hide = () =>
      guides.hideResponse(response!.value.id, (hidden) =>
        sermonDiscussionResponseHideAudit(null, hidden)
      );
    const statuses = async () =>
      (await guides.listResponses({ limit: 10 })).items.map(
        (item) => item.status
      );

    vi.spyOn(audit, "recordAll").mockRejectedValueOnce(
      new Error("audit store unavailable")
    );
    await expect(hide()).rejects.toThrow("audit store unavailable");
    expect(await statuses()).toEqual(["shared_with_group"]);

    expect((await hide())?.status).toBe("hidden");
    expect(await hide()).toBeNull();
    expect(await statuses()).toEqual(["hidden"]);
    const rows = audit.logs.filter(
      (row) => row.action === "sermon_discussion_response.hide"
    );
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(secret);
  });
});

function request(app: TestApp, accessToken: string, call: Call) {
  const isAdmin = call.url.startsWith("/v1/admin/");
  return app.inject({
    method: call.method,
    url: call.url,
    headers: isAdmin
      ? { authorization: `Bearer ${accessToken}` }
      : { "x-external-user-id": "ext_synthetic_installation" },
    ...(call.payload ? { payload: call.payload } : {})
  });
}
