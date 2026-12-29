import { randomUUID } from "node:crypto";

import { lifePostSchema } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

describe("what search engines ask the website for", () => {
  it("names the site map, and keeps the public API open", async () => {
    const { app, close } = await buildTestApp();
    const response = await app.inject("/v1/public/robots");
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/plain");
    expect(response.body).toMatch(/^Sitemap: https?:\/\/[^/\s]+\/sitemap\.xml$/m);
    const closed = [...response.body.matchAll(/^Disallow: (.+)$/gm)].map(([, path]) => path!);
    expect(closed).toEqual(["/admin/", "/v1/admin/"]);
    await close();
  });

  it("lists the site's pages and its public events alone", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const authorization = `Bearer ${accessToken}`;
    const ids: Record<string, string> = {};
    for (const visibility of ["public", "members", "draft"]) {
      const created = expectResponseData(
        await app.inject({
          method: "POST",
          url: "/v1/admin/life-posts",
          headers: { authorization },
          payload: {
            clientRequestId: randomUUID(),
            sourceLocale: "en",
            type: "event",
            title: "Lunch",
            body: "Come and eat.",
            startsAt: "2099-06-20T20:30:00.000Z",
            endsAt: "2099-06-20T22:00:00.000Z",
            location: "Hall"
          }
        }),
        lifePostSchema,
        "event"
      );
      ids[visibility] = created.id;
      if (visibility === "draft") continue;
      const published = await app.inject({
        method: "POST",
        url: `/v1/admin/life-posts/${created.id}/publish`,
        headers: { authorization, "x-life-post-revision": String(created.revision) },
        payload: { visibility }
      });
      expect(published.statusCode).toBe(200);
    }

    const response = await app.inject("/v1/public/sitemap");
    expect(response.headers["content-type"]).toContain("application/xml");
    const paths = [...response.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      ([, url]) => new URL(url!).pathname
    );
    expect(paths.slice(0, 5)).toEqual(["/", "/events", "/app", "/privacy", "/terms"]);
    expect(paths).toContain(`/events/${ids.public}`);
    expect(paths).not.toContain(`/events/${ids.members}`);
    expect(paths).not.toContain(`/events/${ids.draft}`);
    expect(new Set(paths).size).toBe(paths.length);
    await harness.close();
  });
});
