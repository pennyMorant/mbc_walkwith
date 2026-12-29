import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { type WorshipOverview, worshipOverviewSchema, youtubeVideoId } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { useWorshipPage } from "../src/features/worship/composables/use_worship_page";
import { serviceStatus, serviceWhen, weekdayItems } from "../src/features/worship/worship_presenters";

const api = usePageHarness();
const dates = ["2026-12-20", "2026-12-27", "2027-01-03"];
const schedule = {
  weekday: 0,
  startTime: "10:30",
  durationMinutes: 90,
  channelUrl: null,
  isShown: true,
  revision: 1,
  updatedAt: "2026-12-01T00:00:00.000Z"
};
const service = (date: string, video: string | null = null, revision = 0) => ({
  date,
  startsAt: `${date}T18:30:00.000Z`,
  endsAt: `${date}T20:00:00.000Z`,
  youtubeVideoId: video,
  revision
});

/** The page over a backend that keeps the videos, as the real one does. */
async function open(start: WorshipOverview["schedule"] = schedule) {
  let stored: WorshipOverview = worshipOverviewSchema.parse({
    timeZone: "America/Los_Angeles",
    schedule: start,
    services: start ? dates.map((date) => service(date)) : []
  });
  const refused = new Set<string>();
  api.on("GET /worship", () => stored);
  api.on("PUT /worship/schedule", ({ body }) => {
    const { expectedRevision, ...values } = body as { expectedRevision: number } & typeof schedule;
    if (expectedRevision !== (stored.schedule?.revision ?? 0)) {
      throw new FailedAnswer(409, "worship_state_changed");
    }
    stored = {
      ...stored,
      schedule: { ...schedule, ...values, revision: expectedRevision + 1 },
      services: dates.map((date) => ({
        ...service(date),
        startsAt: values.startTime === "11:00" ? `${date}T19:00:00.000Z` : `${date}T18:30:00.000Z`
      }))
    };
    return stored;
  });
  for (const date of dates) {
    api.on(`PUT /worship/services/${date}`, ({ body }) => {
      if (refused.has(date)) throw new FailedAnswer(409, "worship_video_already_used");
      const { videoUrl, expectedRevision } = body as { videoUrl: string | null; expectedRevision: number };
      stored = {
        ...stored,
        services: stored.services.map((item) =>
          item.date === date
            ? service(date, videoUrl && youtubeVideoId(videoUrl), expectedRevision + 1)
            : item
        )
      };
      return stored;
    });
  }
  const page = api.runController(useWorshipPage);
  await api.settle();
  const saves = () => api.sent.filter((request) => request.method === "PUT");
  return { page, refused, saves };
}

describe("the weekly service page", () => {
  test("sets the weekly time first; the weeks to paste links for follow", async () => {
    const { page, saves } = await open(null);
    expect(page.services.value).toHaveLength(0);
    page.saveSchedule();
    expect(saves()).toHaveLength(0);
    expect(page.scheduleErrors.value.startTime).toHaveLength(1);
    page.scheduleForm.startTime = "10:30";
    page.scheduleForm.channelUrl = "https://example.com/@church";
    page.saveSchedule();
    expect(page.scheduleErrors.value.channelUrl).toHaveLength(1);
    page.scheduleForm.channelUrl = "";
    page.saveSchedule();
    await api.settle();
    expect(saves()[0]!.body).toMatchObject({ expectedRevision: 0, weekday: 0, channelUrl: null });
    expect(Object.keys(page.links)).toEqual(dates);
    expect(page.guard.isDirty.value).toBe(false);
  });

  test("saves only the weeks whose link changed", async () => {
    const { page, saves } = await open();
    page.links[dates[1]!] = "https://youtu.be/service0001?feature=share";
    page.saveLinks();
    await api.settle();
    expect(saves().map((request) => request.path)).toEqual([`/worship/services/${dates[1]}`]);
    expect(page.links[dates[1]!]).toBe("https://youtu.be/service0001");
    expect(page.guard.isDirty.value).toBe(false);
    page.links[dates[1]!] = "";
    page.saveLinks();
    await api.settle();
    expect(saves()[1]!.body).toEqual({ expectedRevision: 1, videoUrl: null });
  });

  test("stops at a wrong link and at one used twice", async () => {
    const { page, saves } = await open();
    page.links[dates[1]!] = "https://youtu.be/service0001";
    page.links[dates[2]!] = "https://youtu.be/service0001";
    page.saveLinks();
    expect(page.linksErrors.value[dates[2]!]).toHaveLength(1);
    page.links[dates[2]!] = "https://example.com/live";
    page.saveLinks();
    expect(page.linksErrors.value[dates[2]!]).toHaveLength(1);
    expect(saves()).toHaveLength(0);
  });

  test("goes on after a refused week without sending the saved ones again", async () => {
    const { page, refused, saves } = await open();
    refused.add(dates[2]!);
    page.links[dates[1]!] = "https://youtu.be/service0001";
    page.links[dates[2]!] = "https://youtu.be/service0002";
    page.saveLinks();
    await api.settle();
    expect(page.linksError.value).not.toBe("");
    expect(page.links[dates[2]!]).toBe("https://youtu.be/service0002");
    refused.clear();
    page.saveLinks();
    await api.settle();
    expect(saves().map((request) => request.path.slice(-10))).toEqual([dates[1]!, dates[2]!, dates[2]!]);
    expect(page.linksError.value).toBe("");
    expect(page.guard.isDirty.value).toBe(false);
  });

  test("keeps the links being typed while the time is saved", async () => {
    const { page } = await open();
    page.links[dates[1]!] = "https://youtu.be/service0001";
    page.scheduleForm.startTime = "11:00";
    page.saveSchedule();
    await api.settle();
    expect(page.links[dates[1]!]).toBe("https://youtu.be/service0001");
    expect(page.guard.isFormDirty("links")).toBe(true);
    expect(page.guard.isFormDirty("schedule")).toBe(false);
    expect(page.services.value[1]!.startsAt).toBe("2026-12-27T19:00:00.000Z");
  });

  test("warns that another day takes out links, also ones not saved yet", async () => {
    const { page } = await open();
    page.scheduleForm.weekday = 6;
    expect(page.clearsLinks.value).toBe(false);
    page.links[dates[1]!] = "https://youtu.be/service0001";
    expect(page.clearsLinks.value).toBe(true);
    page.scheduleForm.weekday = 0;
    expect(page.clearsLinks.value).toBe(false);
  });
});

test("names days and times where the church is", () => {
  expect(weekdayItems("en")[0]).toEqual({ value: 0, title: "Sunday" });
  expect(weekdayItems("zh-Hans")[6]!.title).toBe("星期六");
  expect(serviceWhen(service(dates[1]!), "America/Los_Angeles", "en")).toMatch(/Sun, Dec 27.*10:30/);
  const services = dates.map((date) => service(date));
  const labels = (now: string) =>
    services.map((item) => serviceStatus(item, services, (key) => key, new Date(now))?.label ?? null);
  expect(labels("2026-12-24T00:00:00Z")).toEqual(["worship.over", "worship.nextNoLink", null]);
  expect(labels("2026-12-27T19:00:00Z")).toEqual(["worship.over", "worship.liveNoLink", null]);
});
