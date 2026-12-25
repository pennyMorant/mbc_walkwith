import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { buildTestApp, login, loginMember } from "./route_test_harness.js";

// These lists name a row by `<time>~<uuid>`. Their cursor pattern let through
// times that do not exist: February 30 and hour 24 were read as another
// time and paged from there, and month 13 was no date at all, so the
// repository threw and the request failed with a 500 instead of the 400 a
// malformed cursor gets.
describe("list cursors naming a time that does not exist", () => {
  it("are refused as malformed on every `<time>~<uuid>` list", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: `cursor-${randomUUID()}@example.com`,
        displayName: "Synthetic Cursor Member"
      });
      const lists: {
        url: string;
        query?: string;
        token: string;
        before?: string;
      }[] = [
        // Their cursor names the priority and the start before that time.
        ...[
          { url: "/v1/life/posts", token: member.accessToken },
          { url: "/v1/member/life/posts", token: member.accessToken },
          { url: "/v1/admin/life-posts", token: accessToken }
        ].map((list) => ({ ...list, before: "0~none~" })),
        { url: "/v1/admin/audit-logs", token: accessToken },
        { url: "/v1/admin/notifications/deliveries", token: accessToken },
        { url: "/v1/me/event-registrations", token: member.accessToken },
        { url: "/v1/member/giving/statements", token: member.accessToken },
        ...[
          "giving/statements",
          "giving/provider-events",
          "media",
          "media/cleanup-tasks",
          "sermons/audio-cleanups",
          "sermon-discussion-guides",
          `sermon-discussion-guides/${randomUUID()}/responses`,
          "bible/verse-notes",
          "reading-plans",
          "reading-plans/assignments"
        ].map((path) => ({ url: `/v1/admin/${path}`, token: accessToken })),
        { url: "/v1/reading-plans", token: member.accessToken },
        {
          url: "/v1/bible/verse-notes",
          query: "verseId=rom.8.28&",
          token: member.accessToken
        }
      ];
      for (const time of [
        "2031-02-30T00:00:00.000Z",
        "2031-03-02T24:00:00.000Z",
        "2031-13-02T00:00:00.000Z"
      ]) {
        for (const list of lists) {
          const cursor = encodeURIComponent(
            `${list.before ?? ""}${time}~${randomUUID()}`
          );
          const response = await app.inject({
            method: "GET",
            url: `${list.url}?${list.query ?? ""}cursor=${cursor}`,
            headers: { authorization: `Bearer ${list.token}` }
          });
          expect(response.statusCode, `${list.url} ${time}`).toBe(400);
          expect(response.json().error).toMatchObject({
            code: "validation_failed",
            category: "validation_error"
          });
        }
      }

      // A cursor naming a real time is still a page.
      for (const list of lists) {
        const response = await app.inject({
          method: "GET",
          url: `${list.url}?${list.query ?? ""}cursor=${encodeURIComponent(`${list.before ?? ""}2031-03-02T00:00:00.000Z~${randomUUID()}`)}`,
          headers: { authorization: `Bearer ${list.token}` }
        });
        expect(response.statusCode, list.url).toBe(200);
        // The page and its envelope name the same next page.
        expect(response.json().data.nextCursor, list.url).toBeNull();
        expect(response.json().meta.pagination.nextCursor, list.url).toBeNull();
      }
    } finally {
      await harness.close();
    }
  });
});
