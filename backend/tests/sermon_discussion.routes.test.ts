import {
  publicSermonDiscussionGuideSchema,
  sermonDiscussionSaveRequestSchema,
  sermonDiscussionSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

import type { AppConfig } from "../src/config/env.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemorySermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/in-memory-sermon-discussion-guide.repository.js";
import { SermonDiscussionGuideService } from "../src/modules/sermon-discussion-guides/sermon-discussion-guide.service.js";
import type { SermonService } from "../src/modules/sermons/sermon.service.js";
import { sermonDiscussionGuides } from "../src/shared/db/schema/sermon_discussion_guides.js";
import { sermons } from "../src/shared/db/schema/sermons.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { eq } from "drizzle-orm";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
const modes: [string, Partial<AppConfig>][] = [["in memory", {}]];
if (databaseUrl) {
  modes.push(["in Postgres", { useMockData: false, databaseUrl }]);
}

const discussion = {
  questions: [
    { id: "q1", prompt: "Which sentence stays with you?" },
    { id: "q2", prompt: "How will you prepare this week?" }
  ],
  actionSteps: [{ id: "a1", title: "Call one person." }],
  prayerPrompts: ["For patience."]
};

describe.each(modes)("a sermon's discussion %s", (_, config) => {
  const managed =
    config.useMockData === false ? createManagedDb(databaseUrl!) : null;
  afterAll(() => managed?.close());

  it("is written with the sermon and public while the sermon is", async () => {
    const harness = await buildTestApp(config);
    const { app } = harness;
    const { accessToken } = await login(app);
    const headers = { authorization: `Bearer ${accessToken}` };
    let sermonId = "sermon-romans-hope";
    if (managed) {
      const [row] = await managed.db
        .insert(sermons)
        .values({
          title: "Synthetic sermon",
          speaker: "Synthetic Speaker",
          sermonDate: new Date("2026-07-05T18:00:00.000Z"),
          status: "published"
        })
        .returning({ id: sermons.id });
      sermonId = row!.id;
    }
    const url = `/v1/admin/sermons/${sermonId}/discussion`;
    const read = () => app.inject({ method: "GET", url, headers });
    const save = (expectedRevision: number | null, content = discussion) =>
      app.inject({
        method: "PUT",
        url,
        headers,
        payload: { expectedRevision, ...content }
      });
    const publicUrl = `/v1/sermons/${sermonId}/discussion-guide`;
    const readPublic = () => app.inject({ method: "GET", url: publicUrl });

    try {
      const empty = { questions: [], actionSteps: [], prayerPrompts: [] };
      expect((await read()).json().data).toEqual({ revision: null, ...empty });
      expect((await readPublic()).statusCode).toBe(404);
      // Nothing to save makes nothing.
      expect((await save(null, empty)).json().data.revision).toBeNull();

      const saved = expectResponseData(
        await save(null),
        sermonDiscussionSchema,
        "discussion save"
      );
      expect(saved).toEqual({ revision: 0, ...discussion });
      expect((await read()).json().data).toEqual(saved);
      const shown = expectResponseData(
        await readPublic(),
        publicSermonDiscussionGuideSchema,
        "public discussion"
      );
      expect(shown.questions!.map((question) => question.prompt)).toEqual(
        discussion.questions.map((question) => question.prompt)
      );
      expect(shown.title.length).toBeGreaterThan(0);
      expect(shown.actionSteps![0]!.title).toBe("Call one person.");

      // Another admin saved meanwhile.
      expect((await save(null)).json().error).toMatchObject({
        code: "sermon_discussion_guide_state_changed"
      });
      const response = await app.inject({
        method: "POST",
        url: `/v1/sermon-discussion-guides/${shown.id}/responses`,
        headers: { "x-external-user-id": "ext_synthetic_reader" },
        payload: {
          clientRequestId: randomUUID(),
          questionId: "q2",
          content: "Synthetic answer.",
          status: "private"
        }
      });
      expect(response.statusCode, response.body).toBe(200);

      // Emptied, it is off the sermon.
      expect((await save(0, empty)).statusCode).toBe(200);
      expect((await readPublic()).statusCode).toBe(404);
      expect((await save(1)).statusCode).toBe(200);
      if (managed) {
        await managed.db
          .update(sermons)
          .set({ status: "draft" })
          .where(eq(sermons.id, sermonId));
        expect((await readPublic()).statusCode).toBe(404);
        const rows = await managed.db
          .select()
          .from(sermonDiscussionGuides)
          .where(eq(sermonDiscussionGuides.sermonId, sermonId));
        expect(rows).toHaveLength(1);
      }

      const missing = await app.inject({
        method: "GET",
        url: `/v1/admin/sermons/${randomUUID()}/discussion`,
        headers
      });
      expect(missing.statusCode).toBe(404);
    } finally {
      if (managed) {
        await managed.db.delete(sermons).where(eq(sermons.id, sermonId));
      }
      await harness.close();
    }
  });
});

it("of a published sermon is changed only by who may publish", async () => {
  const guides = new SermonDiscussionGuideService(
    new InMemorySermonDiscussionGuideRepository(new InMemoryAuditRepository()),
    {
      getById: async (id: string) => ({
        status: id === "live" ? "published" : "draft"
      })
    } as unknown as SermonService
  );
  const save = (sermonId: string, canPublish: boolean) =>
    guides.saveForSermon(
      sermonId,
      { expectedRevision: null, ...discussion },
      { id: null, canPublish }
    );
  await expect(save("live", false)).rejects.toMatchObject({ statusCode: 403 });
  await expect(save("live", true)).resolves.toMatchObject({ revision: 0 });
  await expect(save("draft", false)).resolves.toMatchObject({ revision: 0 });
});

describe("the discussion a save sends", () => {
  it.each([
    ["two questions with one id", { questions: [discussion.questions[0], discussion.questions[0]] }],
    ["a question without words", { questions: [{ id: "q1", prompt: " " }] }],
    ["more than fifty prayers", { prayerPrompts: Array.from({ length: 51 }, () => "Pray.") }]
  ])("is refused with %s", (_, change) => {
    const request = { expectedRevision: null, ...discussion };
    expect(sermonDiscussionSaveRequestSchema.safeParse(request).success).toBe(true);
    expect(
      sermonDiscussionSaveRequestSchema.safeParse({ ...request, ...change }).success
    ).toBe(false);
  });
});
