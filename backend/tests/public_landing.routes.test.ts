import {
  appSettingListResponseSchema,
  lifePostSchema,
  mediaAssetSchema,
  publicLandingResponseSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";
import { orderLandingEvents } from "../src/modules/public/public_landing_content.js";

describe("public landing routes", () => {
  it("orders events by display priority then start time", () => {
    const base = {
      summary: "",
      endsAt: null,
      location: "",
      imageUrl: null,
      ctaLabel: null,
      ctaUrl: null
    };
    const events = orderLandingEvents([
      {
        ...base,
        id: "later-normal",
        title: "Later normal",
        startsAt: "2099-06-20T20:30:00.000Z",
        sort: 0
      },
      {
        ...base,
        id: "earlier-normal",
        title: "Earlier normal",
        startsAt: "2099-06-10T20:30:00.000Z",
        sort: 0
      },
      {
        ...base,
        id: "important",
        title: "Important",
        startsAt: "2099-07-01T20:30:00.000Z",
        sort: 100
      }
    ]);

    expect(events.map((event) => event.id)).toEqual([
      "important",
      "earlier-normal",
      "later-normal"
    ]);
  });

  it("returns public landing resources without sermon content", async () => {
    const harness = await buildTestApp();
    const { app } = harness;

    const response = await app.inject({
      method: "GET",
      url: "/v1/public/landing"
    });

    expect(response.statusCode).toBe(200);
    const landing = expectResponseData(
      response,
      publicLandingResponseSchema,
      "public landing"
    );
    // Its words are the website's own; these are what staff keep up to date.
    expect(landing).toEqual({
      locale: "zh-Hans",
      timeZone: "America/Los_Angeles",
      hero: { imageMediaId: null, imageUrl: "" },
      service: { imageMediaId: null, imageUrl: "", facts: [], actions: [] },
      schedule: { items: [] },
      people: { items: [] },
      events: { items: [] },
      gallery: { items: [] },
      contact: { address: "", links: [] },
      updatedAt: expect.any(String),
      givingOpen: expect.any(Boolean),
      appDownloads: { appStoreUrl: null, googlePlayUrl: null, androidTest: null },
      social: {
        youtubeUrl: null,
        facebookUrl: null,
        instagramUrl: null,
        wechatId: null
      }
    });
    await harness.close();
  });

  it("gives an empty image in a language the default one", async () => {
    const harness = await buildTestApp();
    const { accessToken } = await login(harness.app);
    const headers = { authorization: `Bearer ${accessToken}` };
    const asset = expectResponseData(
      await harness.app.inject({
        method: "POST",
        url: `/v1/admin/media/images?altText=Hall&clientRequestId=${randomUUID()}`,
        headers: { ...headers, "content-type": "image/png", "x-file-name": "hall.png" },
        payload: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64"
        )
      }),
      mediaAssetSchema,
      "landing image"
    );
    for (const [id, value] of [
      ["hero", { imageMediaId: asset.id }],
      ["service", { imageMediaId: asset.id, facts: [] }]
    ] as const) {
      const response = await harness.app.inject({
        method: "PATCH",
        url: `/v1/admin/settings/publicLanding.${id}`,
        headers,
        payload: { value }
      });
      expect(response.statusCode).toBe(200);
    }
    const landing = expectResponseData(
      await harness.app.inject("/v1/public/landing?locale=es"),
      publicLandingResponseSchema
    );
    expect(landing.hero.imageUrl).toBe(asset.url);
    expect(landing.service.imageUrl).toBe(asset.url);
    await harness.close();
  });

  it("projects R2 media metadata into the public gallery", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const headers = { authorization: `Bearer ${accessToken}` };
    const uploadResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/media/images?altText=Church%20fellowship&clientRequestId=${randomUUID()}`,
      headers: {
        ...headers,
        "content-type": "image/png",
        "x-file-name": "fellowship.png"
      },
      payload: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64"
      )
    });
    const asset = expectResponseData(
      uploadResponse,
      mediaAssetSchema,
      "landing gallery upload"
    );

    const invalidReferenceResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.gallery",
      headers,
      payload: {
        value: {
          items: [
            {
              id: "missing",
              mediaId: randomUUID(),
              title: "Missing",
              body: "",
              altText: "Missing",
              sort: 0
            }
          ]
        }
      }
    });
    expect(invalidReferenceResponse.statusCode).toBe(409);
    expect(invalidReferenceResponse.json().error).toMatchObject({
      code: "media_reference_invalid",
      category: "state_conflict",
      sourceLayer: "capability"
    });

    const settingResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.gallery",
      headers,
      payload: {
        value: {
          items: [
            {
              id: "fellowship",
              mediaId: asset.id,
              title: "团契相聚",
              body: "主日后的彼此交流",
              altText: "",
              sort: 20
            }
          ]
        }
      }
    });
    expect(settingResponse.statusCode).toBe(200);

    const landingResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing"
    });
    const landing = expectResponseData(
      landingResponse,
      publicLandingResponseSchema,
      "public landing gallery"
    );
    expect(landing.gallery.items).toEqual([
      expect.objectContaining({
        mediaId: asset.id,
        imageUrl: asset.url,
        altText: "Church fellowship",
        title: "团契相聚"
      })
    ]);

    const restrictionResponse = await app.inject({
      method: "PATCH",
      url: `/v1/admin/media/${asset.id}`,
      headers,
      payload: { consentStatus: "restricted" }
    });
    expect(restrictionResponse.statusCode).toBe(200);
    const restrictedLandingResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing"
    });
    const restrictedLanding = expectResponseData(
      restrictedLandingResponse,
      publicLandingResponseSchema,
      "landing after media restriction"
    );
    expect(restrictedLanding.gallery.items).toEqual([]);
    await harness.close();
  });

  it("projects upcoming published events from the life feature", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/admin/life-posts",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        clientRequestId: randomUUID(),
        type: "event",
        title: "Community welcome lunch",
        body: "Meet church families and ministry leaders after worship.",
        meta: "Fellowship Hall",
        startsAt: "2099-06-20T20:30:00.000Z",
        endsAt: "2099-06-20T22:00:00.000Z",
        visibility: "private",
        ctaLabel: "Event details",
        ctaUrl: "https://example.com/events/welcome-lunch"
      }
    });
    expect(createResponse.statusCode).toBe(200);
    const created = expectResponseData(
      createResponse,
      lifePostSchema,
      "landing event create"
    );

    const reviewResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${created.id}/submit-review`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(created.revision)
      }
    });
    const reviewed = expectResponseData(
      reviewResponse,
      lifePostSchema,
      "landing event review"
    );
    const publishResponse = await app.inject({
      method: "POST",
      url: `/v1/admin/life-posts/${created.id}/publish`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "x-life-post-revision": String(reviewed.revision)
      }
    });
    expect(publishResponse.statusCode).toBe(200);

    const landingResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing?locale=en"
    });
    const landing = expectResponseData(
      landingResponse,
      publicLandingResponseSchema,
      "public landing with events"
    );
    expect(landing.events.items).toEqual([
      expect.objectContaining({
        id: created.id,
        title: "Community welcome lunch",
        summary: "Fellowship Hall",
        ctaLabel: "Event details"
      })
    ]);
    await harness.close();
  });

  it("uses church timezone and falls back to source items", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const headers = { authorization: `Bearer ${accessToken}` };

    const timezoneResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/church.timezone",
      headers,
      payload: { value: "America/New_York" }
    });
    expect(timezoneResponse.statusCode).toBe(200);
    const scheduleResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.schedule",
      headers,
      payload: {
        value: {
          items: [
            {
              id: "weekday-study",
              title: "周中查经",
              dayLabel: "每周三",
              timeLabel: "7:30 PM",
              location: "Online",
              detail: "",
              iconName: "mdi-book-open-page-variant",
              sort: 10
            },
            {
              id: "sunday-worship",
              title: "国语主日崇拜",
              dayLabel: "每周日",
              timeLabel: "1:00 PM",
              location: "Main Sanctuary",
              detail: "",
              iconName: "mdi-church",
              sort: 100
            }
          ]
        }
      }
    });
    expect(scheduleResponse.statusCode).toBe(200);
    const peopleResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.people",
      headers,
      payload: {
        value: {
          items: [
            {
              id: "ministry-worker",
              name: "示例同工",
              role: "同工",
              summary: "教会服事",
              sort: 5
            },
            {
              id: "lead-pastor",
              name: "示例牧者",
              role: "主任牧师",
              summary: "讲道与牧养",
              sort: 50
            }
          ]
        }
      }
    });
    expect(peopleResponse.statusCode).toBe(200);

    const landingResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing?locale=en"
    });
    const landing = expectResponseData(
      landingResponse,
      publicLandingResponseSchema,
      "landing source fallback"
    );
    expect(landing.timeZone).toBe("America/New_York");
    expect(landing.schedule.items[0]?.title).toBe("国语主日崇拜");
    expect(landing.schedule.items.map((item) => item.sort)).toEqual([100, 10]);
    expect(landing.people.items[0]?.name).toBe("示例牧者");
    expect(landing.people.items.map((item) => item.sort)).toEqual([50, 5]);
    await harness.close();
  });

  it("uses admin settings as public landing resource source of truth", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const settingsResponse = await app.inject({
      method: "GET",
      url: "/v1/admin/settings?category=public_landing",
      headers: {
        authorization: `Bearer ${accessToken}`
      }
    });

    expect(settingsResponse.statusCode).toBe(200);
    const settings = expectResponseData(
      settingsResponse,
      appSettingListResponseSchema,
      "public landing settings"
    );
    const perLanguage = ["service", "schedule", "people", "gallery"];
    expect(settings.items.map((setting) => setting.key).sort()).toEqual(
      [
        "publicLanding.hero",
        "publicLanding.events",
        ...["", "en.", "es.", "zh-Hant."].flatMap((locale) =>
          perLanguage.map((id) => `publicLanding.${locale}${id}`)
        )
      ].sort()
    );
    // The website's words, and a language's own hero, are no settings.
    for (const key of ["publicLanding.identity", "publicLanding.en.hero"]) {
      const response = await app.inject({
        method: "PATCH",
        url: `/v1/admin/settings/${key}`,
        headers: { authorization: `Bearer ${accessToken}` },
        payload: { value: {} }
      });
      expect(response.statusCode, key).toBe(404);
    }
    await harness.close();
  });

  it("rejects invalid public landing settings before publishing", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const invalidResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.service",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: {
          title: "Broken service"
        }
      }
    });

    expect(invalidResponse.statusCode).toBe(400);
    expect(invalidResponse.json().error).toMatchObject({
      code: "setting_value_invalid",
      category: "validation_error",
      sourceLayer: "feature",
      evidence: {
        settingKey: "publicLanding.service"
      },
      nextAction: "review_request"
    });

    const staleUrlResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.gallery",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: {
          items: [
            {
              id: "stale-url",
              mediaId: null,
              imageUrl: "https://media.example.com/stale.jpg",
              altText: "",
              title: "",
              body: "",
              sort: 0
            }
          ]
        }
      }
    });
    expect(staleUrlResponse.statusCode).toBe(400);
    expect(staleUrlResponse.json().error.code).toBe("setting_value_invalid");
    await harness.close();
  });

  it("rejects invalid localized public landing settings", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const invalidResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.es.service",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: {
          title: "Broken service"
        }
      }
    });

    expect(invalidResponse.statusCode).toBe(400);
    expect(invalidResponse.json().error).toMatchObject({
      code: "setting_value_invalid",
      evidence: {
        settingKey: "publicLanding.es.service"
      }
    });
    await harness.close();
  });

  it("rejects blank required fields in structured landing items", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const invalidResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.schedule",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: {
          items: [
            {
              id: "schedule-sunday",
              title: "   ",
              dayLabel: "Sunday",
              timeLabel: "10:00 AM",
              location: "Main sanctuary"
            }
          ]
        }
      }
    });

    expect(invalidResponse.statusCode).toBe(400);
    expect(invalidResponse.json().error).toMatchObject({
      code: "setting_value_invalid",
      evidence: {
        settingKey: "publicLanding.schedule"
      }
    });
    await harness.close();
  });

  it("rejects negative landing display priorities", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const response = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.people",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        value: {
          items: [
            {
              id: "pastor",
              name: "Pastor",
              role: "Lead pastor",
              summary: "",
              imageUrl: "",
              sort: -1
            }
          ]
        }
      }
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatchObject({
      code: "setting_value_invalid"
    });
    await harness.close();
  });
});
