import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { buildTestApp, login, loginMember } from "./route_test_harness.js";

const adminLists = [
  "/v1/admin/members",
  "/v1/admin/newcomers",
  "/v1/admin/care-requests",
  "/v1/admin/prayer-requests",
  "/v1/admin/groups",
  "/v1/admin/groups/:groupId/applications",
  "/v1/admin/groups/:groupId/memberships",
  "/v1/admin/groups/:groupId/materials",
  "/v1/admin/groups/:groupId/attendance",
  "/v1/admin/courses",
  "/v1/admin/courses/:courseId/enrollments",
  "/v1/admin/serving/members",
  "/v1/admin/serving/assignments",
  "/v1/admin/serving/availability",
  "/v1/admin/serving/check-ins",
  "/v1/admin/discipleship/journeys",
  "/v1/admin/discipleship/assignments"
];

const memberLists = [
  "/v1/prayer-requests",
  "/v1/member/prayer-requests",
  "/v1/member/prayer-requests/shared",
  "/v1/me/care-requests",
  "/v1/groups",
  "/v1/courses",
  "/v1/me/serving-assignments",
  "/v1/me/serving-availability",
  "/v1/me/serving-check-ins",
  "/v1/me/discipleship"
];

describe("people list routes", () => {
  it("answer a page with its next cursor and refuse a malformed one", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const member = await loginMember(app, {
        email: `pages-${randomUUID()}@example.com`,
        displayName: "Synthetic Page Member"
      });
      const get = (url: string, token: string) =>
        app.inject({
          method: "GET",
          url,
          headers: { authorization: `Bearer ${token}` }
        });
      const firstId = async (url: string) =>
        (await get(url, accessToken)).json().data.items[0].id as string;
      const groupId = await firstId("/v1/admin/groups");
      const courseId = await firstId("/v1/admin/courses");
      const lists = [
        ...adminLists.map((url) => ({
          url: url.replace(":groupId", groupId).replace(":courseId", courseId),
          token: accessToken
        })),
        ...memberLists.map((url) => ({ url, token: member.accessToken }))
      ];

      for (const { url, token } of lists) {
        const response = await get(`${url}?limit=1`, token);
        expect(response.statusCode, url).toBe(200);
        const {
          data,
          meta: { pagination }
        } = response.json();
        expect(data.nextCursor, url).not.toBeUndefined();
        expect(pagination, url).toMatchObject({
          limit: 1,
          nextCursor: data.nextCursor
        });
        if (data.nextCursor) {
          const next = await get(
            `${url}?limit=1&cursor=${encodeURIComponent(data.nextCursor)}`,
            token
          );
          expect(next.statusCode, url).toBe(200);
          expect(next.json().data.items[0], url).not.toEqual(data.items[0]);
        }

        const malformed = encodeURIComponent(
          `2031-02-30T00:00:00.000Z~${randomUUID()}`
        );
        const refused = await get(`${url}?cursor=${malformed}`, token);
        expect(refused.statusCode, url).toBe(400);
        expect(refused.json().error, url).toMatchObject({
          code: "validation_failed"
        });
      }
    } finally {
      await harness.close();
    }
  });
});
