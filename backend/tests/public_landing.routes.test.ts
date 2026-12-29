import {
  appSettingListResponseSchema,
  appSettingSchema,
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
    expect(landing.identity.name).toBe("格兰朵拉国语浸信会");
    expect(landing.locale).toBe("zh-Hans");
    expect(landing.identity.logoUrl).toBe("/mbc_web_logo.png");
    expect(landing.identity.mission).toBe("造就门徒，差派工人，领人归主");
    expect(landing.hero.imageUrl).toBe("");
    expect(landing.service.imageUrl).toBe("");
    expect(landing.service.facts).toEqual([]);
    expect(landing.schedule.items).toEqual([]);
    expect(landing.people.items).toEqual([]);
    expect(landing.events.items).toEqual([]);
    expect(landing.gallery.items).toEqual([]);
    expect(landing.contact.links).toEqual([]);
    expect(landing.entrance.actions.every((action) => action.kind === "anchor"))
      .toBe(true);
    const raw = response.json().data;
    expect(raw).not.toHaveProperty("navigation");
    expect(raw).not.toHaveProperty("brandAction");
    expect(raw.hero).not.toHaveProperty("quickActions");
    expect(landing.hero.primaryActions.every((action) => action.sort === 0))
      .toBe(true);
    expect(landing.footerActions.map((action) => action.href)).toEqual(["#top"]);
    await harness.close();
  });

  it("offers each way in once, none that lead nowhere, in plain words", async () => {
    const harness = await buildTestApp();
    for (const locale of ["zh-Hans", "zh-Hant", "en", "es"]) {
      const landing = expectResponseData(
        await harness.app.inject({
          method: "GET",
          url: `/v1/public/landing?locale=${locale}`
        }),
        publicLandingResponseSchema,
        `public landing ${locale}`
      );
      const actions = [
        ...landing.hero.primaryActions,
        ...landing.service.actions,
        ...landing.entrance.actions,
        ...landing.app.actions,
        ...landing.footerActions
      ];
      const hrefs = actions.map((action) => action.href);
      // One "I'm new" to the first-visit section and "Back to top": the
      // default page has no other section worth a button.
      expect(hrefs, locale).toEqual(["#service", "#top"]);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(landing.hero.kicker.trim().toLowerCase(), locale).not.toBe(
        landing.hero.title.trim().toLowerCase()
      );
      const copy = textValues(landing).join("\n");
      for (const word of [/\bTTS\b/, /entrance/i, /\bentrada/i, /入口/]) {
        expect(copy, `${locale} ${word}`).not.toMatch(word);
      }
    }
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
          eyebrow: "教会剪影",
          title: "无效引用",
          body: "不存在的媒体不能进入官网配置",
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
          eyebrow: "教会剪影",
          title: "一起同行",
          body: "真实的教会生活",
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

  it("returns localized public landing resources by locale query", async () => {
    const harness = await buildTestApp();
    const { app } = harness;

    const spanishResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing?locale=es"
    });
    expect(spanishResponse.statusCode).toBe(200);
    const spanishLanding = expectResponseData(
      spanishResponse,
      publicLandingResponseSchema,
      "spanish public landing"
    );
    expect(spanishLanding.locale).toBe("es");
    expect(spanishLanding.identity.name).toBe(
      "Iglesia Bautista Mandarin de Glendora"
    );
    expect(spanishLanding.hero.primaryActions.map((action) => action.title))
      .toContain("Soy nuevo");

    const traditionalResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing?locale=zh-Hant"
    });
    expect(traditionalResponse.statusCode).toBe(200);
    const traditionalLanding = expectResponseData(
      traditionalResponse,
      publicLandingResponseSchema,
      "traditional public landing"
    );
    expect(traditionalLanding.locale).toBe("zh-Hant");
    expect(traditionalLanding.identity.name).toBe("格蘭朵拉國語浸信會");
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
          eyebrow: "固定聚会",
          title: "一周中的教会生活",
          body: "最新聚会安排",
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
          eyebrow: "认识我们",
          title: "牧者与同工",
          body: "服事团队",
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
    expect(landing.schedule.title).toBe("Church life throughout the week");
    expect(landing.schedule.items[0]?.title).toBe("国语主日崇拜");
    expect(landing.schedule.items.map((item) => item.sort)).toEqual([100, 10]);
    expect(landing.people.title).toBe("Pastors and ministry team");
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
    expect(settings.items.map((setting) => setting.key)).toContain(
      "publicLanding.contact"
    );
    expect(settings.items.map((setting) => setting.key)).toContain(
      "publicLanding.schedule"
    );
    expect(settings.items.map((setting) => setting.key)).toContain(
      "publicLanding.people"
    );
    expect(settings.items.map((setting) => setting.key)).toContain(
      "publicLanding.events"
    );
    expect(settings.items.map((setting) => setting.key)).toContain(
      "publicLanding.es.contact"
    );
    // Only sections the site shows are settings: no navigation bar, no
    // brand or header actions.
    expect(settings.items).toHaveLength(12 * 4);
    expect(
      settings.items.filter((setting) =>
        /\.(brandAction|navigation|headerActions|mobileActions)$/.test(
          setting.key
        )
      )
    ).toEqual([]);
    const retiredResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.navigation",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { value: [] }
    });
    expect(retiredResponse.statusCode).toBe(404);

    const publicResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing"
    });
    const landing = expectResponseData(
      publicResponse,
      publicLandingResponseSchema,
      "public landing before setting update"
    );
    const updatedContact = {
      ...landing.contact,
      links: [
        ...landing.contact.links,
        {
          id: "contact-app-store",
          title: "App Store",
          subtitle: null,
          href: "https://apps.apple.com/",
          iconName: "mdi-apple",
          kind: "external_link",
          target: "new_tab",
          sort: 100
        }
      ]
    };

    const updateResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.contact",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: updatedContact
      }
    });

    expect(updateResponse.statusCode).toBe(200);
    const updatedSetting = expectResponseData(
      updateResponse,
      appSettingSchema,
      "updated public landing contact setting"
    );
    expect(updatedSetting.key).toBe("publicLanding.contact");

    const afterResponse = await app.inject({
      method: "GET",
      url: "/v1/public/landing"
    });
    const afterLanding = expectResponseData(
      afterResponse,
      publicLandingResponseSchema,
      "public landing after setting update"
    );
    expect(afterLanding.contact.links.map((link) => link.id)).toContain(
      "contact-app-store"
    );
    expect(afterLanding.contact.links.at(0)?.href).toBe(
      "https://apps.apple.com/"
    );
    await harness.close();
  });

  it("rejects invalid public landing settings before publishing", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const invalidResponse = await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/publicLanding.contact",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: {
          title: "Broken contact"
        }
      }
    });

    expect(invalidResponse.statusCode).toBe(400);
    expect(invalidResponse.json().error).toMatchObject({
      code: "setting_value_invalid",
      category: "validation_error",
      sourceLayer: "feature",
      evidence: {
        settingKey: "publicLanding.contact"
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
          eyebrow: "Gallery",
          title: "Church life",
          body: "Photos",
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
      url: "/v1/admin/settings/publicLanding.es.contact",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: {
          title: "Broken contact"
        }
      }
    });

    expect(invalidResponse.statusCode).toBe(400);
    expect(invalidResponse.json().error).toMatchObject({
      code: "setting_value_invalid",
      evidence: {
        settingKey: "publicLanding.es.contact"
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
          eyebrow: "Gather",
          title: "Weekly schedule",
          body: "Join us throughout the week.",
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
          eyebrow: "People",
          title: "Church team",
          body: "Meet our team.",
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

function textValues(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(textValues);
  }
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(textValues);
  }
  return [];
}
