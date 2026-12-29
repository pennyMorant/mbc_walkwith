import {
  lifePostSchema,
  type LifePost,
  memberEventRegistrationListResponseSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { z, ZodTypeAny } from "zod";

import { expectResponseData } from "./contract_assertions.js";
import {
  type InjectResponse,
  register,
  type TestApp
} from "./event_registration_route_helpers.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

/**
 * "My event registrations" reads the member's own registrations from
 * `GET /v1/me/event-registrations` instead of every post: each item is the
 * post as the member reads it, with their active registration.
 */
describe("member event registrations", () => {
  it("lists only the member's active registrations on posts they read, newest event first, in their language", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const admin = new Admin(app, accessToken);
      const member = await loginMember(app, {
        email: "my-registrations-member@example.com",
        displayName: "My Registrations Member"
      });
      const other = await loginMember(app, {
        email: "my-registrations-other@example.com",
        displayName: "Other Member"
      });
      const lunch = await admin.publish("Church Lunch", "2031-01-10T18:00:00.000Z");
      const retreat = await admin.publish("Retreat", "2031-03-10T18:00:00.000Z");
      const choir = await admin.publish("Choir Night", "2031-02-10T18:00:00.000Z");
      const cancelled = await admin.publish("Hike", "2031-04-10T18:00:00.000Z");
      const absent = await admin.publish("Workday", "2031-05-10T18:00:00.000Z");
      const hidden = await admin.publish("Board Games", "2031-06-10T18:00:00.000Z");
      const othersOnly = await admin.publish("Picnic", "2031-07-10T18:00:00.000Z");
      await admin.translateTitle(lunch, "Comida de la iglesia");

      for (const post of [lunch, retreat, choir, cancelled, absent, hidden]) {
        expect((await register(app, post.id, member.accessToken, 1)).statusCode).toBe(200);
      }
      const party = await app.inject({
        method: "PATCH",
        url: `/v1/member/life/posts/${retreat.id}/registration`,
        headers: { authorization: `Bearer ${member.accessToken}` },
        payload: { partySize: 2 }
      });
      expect(party.statusCode).toBe(200);
      expect(
        (await app.inject({
          method: "POST",
          url: `/v1/member/life/posts/${cancelled.id}/registration/cancel`,
          headers: { authorization: `Bearer ${member.accessToken}` }
        })).statusCode
      ).toBe(200);
      await admin.setStatus(absent, "absent");
      await admin.setStatus(choir, "checked_in");
      await admin.hide(hidden);
      for (const post of [lunch, othersOnly]) {
        expect((await register(app, post.id, other.accessToken, 1)).statusCode).toBe(200);
      }
      await admin.addOffline(retreat);

      const response = await app.inject({
        method: "GET",
        url: "/v1/me/event-registrations",
        headers: {
          authorization: `Bearer ${member.accessToken}`,
          "accept-language": "es-MX"
        }
      });
      expect(response.statusCode).toBe(200);
      const page = dataOf(
        response,
        memberEventRegistrationListResponseSchema,
        "my event registrations"
      );
      expect(response.json().meta).toEqual({
        pagination: { limit: 50, nextCursor: null }
      });
      expect(page.nextCursor).toBeNull();
      expect(
        page.items.map((post) => ({
          id: post.id,
          title: post.title,
          status: post.registrationSummary.myRegistrationStatus,
          partySize: post.registrationSummary.myPartySize,
          checkInMethod: post.registrationSummary.myCheckInMethod
        }))
      ).toEqual([
        {
          id: retreat.id,
          title: "Retreat",
          status: "confirmed",
          partySize: 2,
          checkInMethod: null
        },
        {
          id: choir.id,
          title: "Choir Night",
          status: "checked_in",
          partySize: 1,
          checkInMethod: "admin_manual"
        },
        {
          id: lunch.id,
          title: "Comida de la iglesia",
          status: "confirmed",
          partySize: 1,
          checkInMethod: null
        }
      ]);
      const [retreatItem, choirItem, lunchItem] = page.items;
      expect(choirItem!.registrationSummary.myCheckedInAt).not.toBeNull();
      // The spots count everyone's registrations, as a post read does.
      expect(retreatItem!.registrationSummary).toMatchObject({
        registeredCount: 3,
        remainingCount: 7
      });
      expect(lunchItem!.registrationSummary.registeredCount).toBe(2);
      expect(retreatItem).toMatchObject({ isRead: false, readAt: null });
    } finally {
      await harness.close();
    }
  });

  it("pages through the member's registrations with the cursor", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const admin = new Admin(app, accessToken);
      const member = await loginMember(app, {
        email: "paged-registrations-member@example.com",
        displayName: "Paged Registrations Member"
      });
      // Two events on the same start time, and one without a start time,
      // which sorts by when the member registered.
      const posts = [
        await admin.publish("Spring Fair", "2031-04-01T18:00:00.000Z"),
        await admin.publish("Spring Concert", "2031-04-01T18:00:00.000Z"),
        await admin.publish("Prayer Walk", null),
        await admin.publish("Winter Social", "2030-12-01T18:00:00.000Z")
      ];
      for (const post of posts) {
        expect((await register(app, post.id, member.accessToken, 1)).statusCode).toBe(200);
      }

      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const query: string = cursor
          ? `?limit=1&cursor=${encodeURIComponent(cursor)}`
          : "?limit=1";
        const response = await app.inject({
          method: "GET",
          url: `/v1/me/event-registrations${query}`,
          headers: { authorization: `Bearer ${member.accessToken}` }
        });
        const page = dataOf(
          response,
          memberEventRegistrationListResponseSchema,
          "registration page"
        );
        expect(page.items).toHaveLength(1);
        seen.push(page.items[0]!.title);
        cursor = page.nextCursor;
        pages += 1;
      } while (cursor !== null && pages < 10);

      // The post without a start time was registered for today, before 2031.
      expect(seen).toHaveLength(4);
      expect(new Set(seen).size).toBe(4);
      expect(seen.slice(0, 2).sort()).toEqual(["Spring Concert", "Spring Fair"]);
      expect(seen.slice(2)).toEqual(["Winter Social", "Prayer Walk"]);
    } finally {
      await harness.close();
    }
  });

  it("is only for a signed-in member and checks the page request", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const member = await loginMember(app, {
        email: "registrations-query-member@example.com",
        displayName: "Registrations Query Member"
      });
      const guest = await app.inject({
        method: "GET",
        url: "/v1/me/event-registrations"
      });
      expect(guest.statusCode).toBe(401);

      for (const query of [
        "?limit=101",
        "?limit=0",
        "?cursor=yesterday",
        `?cursor=2031-01-01T00:00:00Z~${randomUUID()}`
      ]) {
        const response = await app.inject({
          method: "GET",
          url: `/v1/me/event-registrations${query}`,
          headers: { authorization: `Bearer ${member.accessToken}` }
        });
        expect(response.statusCode, query).toBe(400);
        expect(response.json().error).toMatchObject({
          code: "validation_failed"
        });
      }

      const empty = await app.inject({
        method: "GET",
        url: "/v1/me/event-registrations",
        headers: { authorization: `Bearer ${member.accessToken}` }
      });
      expect(
        dataOf(
          empty,
          memberEventRegistrationListResponseSchema,
          "no registrations"
        )
      ).toEqual({ items: [], nextCursor: null });
    } finally {
      await harness.close();
    }
  });
});

/** The admin who publishes the events and changes registrations. */
class Admin {
  constructor(
    private readonly app: TestApp,
    private readonly accessToken: string
  ) {}

  private get headers() {
    return { authorization: `Bearer ${this.accessToken}` };
  }

  async publish(title: string, startsAt: string | null): Promise<LifePost> {
    const created = dataOf(
      await this.app.inject({
        method: "POST",
        url: "/v1/admin/life-posts",
        headers: this.headers,
        payload: {
          clientRequestId: randomUUID(),
          type: "fellowship",
          title,
          body: "Registration list fixture.",
          iconName: "event",
          startsAt,
          visibility: "private",
          registrationEnabled: true,
          registrationCapacity: 10,
          registrationMaxPartySize: 3
        }
      }),
      lifePostSchema,
      `${title} create`
    );
    return dataOf(
      await this.app.inject({
        method: "POST",
        url: `/v1/admin/life-posts/${created.id}/publish`,
        headers: {
          ...this.headers,
          "x-life-post-revision": String(created.revision)
        },
        payload: { visibility: "members" }
      }),
      lifePostSchema,
      `${title} publish`
    );
  }

  async translateTitle(post: LifePost, title: string) {
    const response = await this.app.inject({
      method: "PUT",
      url: `/v1/admin/content-localizations/life_post/${post.id}/es`,
      headers: this.headers,
      payload: { sourceVersion: post.revision, fields: { title } }
    });
    expect(response.statusCode).toBe(200);
  }

  async hide(post: LifePost) {
    const response = await this.app.inject({
      method: "PATCH",
      url: `/v1/admin/life-posts/${post.id}`,
      headers: {
        ...this.headers,
        "x-life-post-revision": String(post.revision)
      },
      payload: { visibility: "private" }
    });
    expect(response.statusCode).toBe(200);
  }

  /** Sets the status of the one registration on [post]. */
  async setStatus(post: LifePost, status: string) {
    const list = await this.app.inject({
      method: "GET",
      url: `/v1/admin/life-posts/${post.id}/registrations`,
      headers: this.headers
    });
    const [registration] = list.json().data.items as { id: string }[];
    const response = await this.app.inject({
      method: "PATCH",
      url: `/v1/admin/life-posts/${post.id}/registrations/${registration!.id}`,
      headers: this.headers,
      payload: { status }
    });
    expect(response.statusCode).toBe(200);
  }

  async addOffline(post: LifePost) {
    const response = await this.app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${post.id}/registrations`,
      headers: this.headers,
      payload: {
        clientRequestId: randomUUID(),
        attendeeName: "Walk-in Guest",
        partySize: 1
      }
    });
    expect(response.statusCode).toBe(200);
  }
}

/** The response's data checked against [schema], as the schema outputs it. */
function dataOf<S extends ZodTypeAny>(
  response: InjectResponse,
  schema: S,
  label: string
): z.output<S> {
  return schema.parse(expectResponseData(response, schema, label));
}
