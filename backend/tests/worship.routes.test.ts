import {
  adminLoginResponseSchema,
  publicWorshipResponseSchema,
  worshipOverviewSchema,
  worshipScheduleSaveRequestSchema
} from "@mbc/api-contracts";
import { inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createManagedDb } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  worshipSchedule,
  worshipServices
} from "../src/shared/db/schema/worship.js";
import { auditRowsFor } from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, testConfig } from "./route_test_harness.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
// Its own account: other files take theirs out while this one runs.
const adminEmail = "worship-admin@example.com";
// Its own address too: sign-ins are counted by address, here by a moved clock.
const remoteAddress = "203.0.113.77";
const viewerEmail = "worship-viewer@example.com";
const channel = ["https://www.youtube", "com/@synthetic-church"].join(".");
const video = (number: number) => `https://youtu.be/service${String(number).padStart(4, "0")}`;
const weekly = {
  expectedRevision: 0,
  weekday: 0,
  startTime: "10:30",
  durationMinutes: 90,
  channelUrl: channel,
  isShown: true
};

/** Takes out what a test wrote: only this file has services. */
async function cleanUpDatabase() {
  const { db, close } = createManagedDb(databaseUrl!);
  await db.delete(worshipServices);
  await db.delete(worshipSchedule);
  await db
    .delete(auditLogs)
    .where(inArray(auditLogs.resourceType, ["worship_schedule", "worship_service"]));
  await db
    .delete(adminUsers)
    .where(inArray(adminUsers.email, [viewerEmail, adminEmail]));
  await close();
}

// The same requests, answered from memory and from Postgres.
describe.each(databaseUrl ? ["memory", "Postgres"] : ["memory"])("weekly service in %s", (store) => {
  const closers: (() => Promise<unknown>)[] = [];
  afterEach(async () => {
    vi.useRealTimers();
    for (const close of closers.splice(0)) await close();
  });

  async function setup() {
    const inPostgres = store === "Postgres";
    const { app, close } = await buildTestApp(
      {
        devAdminEmail: adminEmail,
        ...(inPostgres
          ? { useMockData: false, databaseUrl, adminAuthRateLimitPerIp: 1_000_000 }
          : {})
      }
    );
    closers.push(close);
    if (inPostgres) closers.unshift(cleanUpDatabase);
    // The day before Christmas; each move of the clock signs in anew.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T18:00:00Z") });
    const login = async (email = adminEmail, password = testConfig.devAdminPassword) =>
      expectResponseData(
        await app.inject({
          method: "POST",
          url: "/v1/admin/auth/login",
          remoteAddress,
          payload: { email, password }
        }),
        adminLoginResponseSchema,
        email
      );
    let { accessToken } = await login();
    const goTo = async (moment: string) => {
      vi.setSystemTime(new Date(moment));
      ({ accessToken } = await login());
    };
    const call = (
      method: "GET" | "POST" | "PUT",
      url: string,
      payload?: object,
      token?: string
    ) =>
      app.inject({
        method,
        url,
        remoteAddress,
        headers: { authorization: `Bearer ${token ?? accessToken}` },
        ...(payload ? { payload } : {})
      });
    return { app, call, goTo, login, token: () => accessToken };
  }

  type Setup = Awaited<ReturnType<typeof setup>>;

  function week({ app, call }: Setup) {
    return {
      schedule: (values: object = {}) =>
        call("PUT", "/v1/admin/worship/schedule", { ...weekly, ...values }),
      service: (date: string, values: object) =>
        call("PUT", `/v1/admin/worship/services/${date}`, {
          expectedRevision: 0,
          ...values
        }),
      overview: async () =>
        expectResponseData(
          await call("GET", "/v1/admin/worship"),
          worshipOverviewSchema,
          "overview"
        ),
      website: async () =>
        expectResponseData(
          await app.inject({ method: "GET", url: "/v1/public/worship" }),
          publicWorshipResponseSchema,
          "website"
        ).worship
    };
  }

  // Sundays; 10:30 there is 18:30 UTC.
  const [first, second] = ["2026-12-27", "2027-01-03"] as const;

  it("shows nothing until the weekly service is set, and nothing once hidden", async () => {
    const { overview, schedule, website } = week(await setup());
    expect(await website()).toBeNull();
    expect(await overview()).toMatchObject({
      timeZone: "America/Los_Angeles",
      schedule: null,
      services: []
    });
    const saved = expectResponseData(await schedule(), worshipOverviewSchema, "saved");
    expect(saved.schedule).toMatchObject({ revision: 1, startTime: "10:30" });
    expect(saved.services).toHaveLength(6);
    expect(await website()).toMatchObject({
      channelUrl: channel,
      latest: null,
      next: { youtubeVideoId: null }
    });
    expect((await schedule({ expectedRevision: 1, isShown: false })).statusCode).toBe(200);
    expect(await website()).toBeNull();
  });

  it("goes from the coming service to the one to watch again by the clock alone", async () => {
    const test = await setup();
    const { schedule, service, website } = week(test);
    await schedule();
    expect((await service(first, { videoUrl: `${video(1)}?feature=share` })).statusCode).toBe(200);
    expect((await service(second, { videoUrl: video(2) })).statusCode).toBe(200);
    const next = {
      startsAt: "2026-12-27T18:30:00.000Z",
      endsAt: "2026-12-27T20:00:00.000Z",
      youtubeVideoId: "service0001"
    };
    expect(await website()).toMatchObject({ next, latest: null });
    await test.goTo("2026-12-27T19:59:59Z");
    expect(await website()).toMatchObject({ next, latest: null });
    await test.goTo("2026-12-27T20:00:00Z");
    expect(await website()).toMatchObject({
      next: { startsAt: "2027-01-03T18:30:00.000Z", youtubeVideoId: "service0002" },
      latest: next
    });
  });

  it("asks for a missing link from three days before to the end", async () => {
    const test = await setup();
    const { schedule, service } = week(test);
    const asks = async () => {
      const answer = await test.call("GET", "/v1/admin/dashboard");
      return answer
        .json()
        .data.actionItems.some((item: { id: string }) => item.id === "worship_video");
    };
    expect(await asks()).toBe(false);
    await schedule();
    expect(await asks()).toBe(false); // 72 h and 30 min before
    await test.goTo("2026-12-24T18:30:00Z");
    expect(await asks()).toBe(true);
    await test.goTo("2026-12-27T19:59:59Z");
    expect(await asks()).toBe(true);
    await schedule({ expectedRevision: 1, isShown: false });
    expect(await asks()).toBe(false);
    await schedule({ expectedRevision: 2 });
    await service(first, { videoUrl: video(1) });
    expect(await asks()).toBe(false);
  });

  it("refuses last week's link, other links and other days", async () => {
    const { schedule, service } = week(await setup());
    await schedule();
    await service(first, { videoUrl: video(1) });
    const again = await service(second, { videoUrl: video(1) });
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("worship_video_already_used");
    expect(again.json().error.message).toContain(first);
    expect((await service(first, { expectedRevision: 1, videoUrl: video(1) })).statusCode).toBe(200);
    expect((await service(second, { videoUrl: "https://example.com/live" })).statusCode).toBe(400);
    expect((await service("2027-02-30", { videoUrl: null })).statusCode).toBe(400);
    const other = await service("2026-12-28", { videoUrl: null });
    expect(other.json().error.code).toBe("worship_service_not_scheduled");
  });

  it("applies one of two changes made from the same state", async () => {
    const { overview, schedule, service } = week(await setup());
    const schedules = await Promise.all([schedule(), schedule({ startTime: "11:00" })]);
    expect(schedules.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    const both = await Promise.all([
      service(first, { videoUrl: video(1) }),
      service(first, { videoUrl: video(2) })
    ]);
    expect(both.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    expect((await overview()).services.find((item) => item.date === first)?.revision).toBe(1);
  });

  it("starts the coming weeks afresh on another weekday, and keeps what is over", async () => {
    const test = await setup();
    const { overview, schedule, service, website } = week(test);
    await schedule();
    await service(first, { videoUrl: video(1) });
    await service(second, { videoUrl: video(2) });
    await test.goTo("2026-12-28T18:00:00Z");
    expect((await schedule({ expectedRevision: 1, weekday: 6 })).statusCode).toBe(200);
    expect(await website()).toMatchObject({
      latest: { youtubeVideoId: "service0001" },
      next: { startsAt: "2027-01-02T18:30:00.000Z", youtubeVideoId: null }
    });
    expect((await schedule({ expectedRevision: 2 })).statusCode).toBe(200);
    expect(
      (await overview()).services.map((item) => [item.date, item.youtubeVideoId]).slice(0, 2)
    ).toEqual([[first, "service0001"], [second, null]]);
  });

  it("lets viewers read only, and records each change", async () => {
    const test = await setup();
    const { schedule, service } = week(test);
    await test.call("POST", "/v1/admin/users", {
      email: viewerEmail,
      name: "Viewer",
      role: "viewer",
      password: "synthetic-password"
    });
    const viewer = await test.login(viewerEmail, "synthetic-password");
    const read = await test.call("GET", "/v1/admin/worship", undefined, viewer.accessToken);
    expect(read.statusCode).toBe(200);
    const write = await test.call("PUT", "/v1/admin/worship/schedule", weekly, viewer.accessToken);
    expect(write.statusCode).toBe(403);
    expect((await test.app.inject({ method: "GET", url: "/v1/admin/worship" })).statusCode).toBe(401);

    await schedule();
    await service(first, { videoUrl: video(1) });
    const rows = await auditRowsFor(test.app, test.token(), "worship_service.save", "worship_service");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      resourceId: first,
      afterJson: { youtubeVideoId: "service0001" }
    });
  });
});

describe("the weekly service's fields", () => {
  it("takes links to a channel only", () => {
    const takes = (channelUrl: string) =>
      worshipScheduleSaveRequestSchema.safeParse({ ...weekly, channelUrl }).success;
    const site = channel.slice(0, channel.indexOf("@"));
    expect(takes(channel)).toBe(true);
    expect(takes(`${site}channel/UCsynthetic`)).toBe(true);
    for (const link of [site, `${site}channel`, `${site}watch?v=service0001`, "https://example.com/@church", "@church"]) {
      expect(takes(link)).toBe(false);
    }
  });
});
