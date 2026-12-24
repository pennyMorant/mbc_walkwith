import {
  appSettingListResponseSchema,
  appSettingSchema,
  publicLandingResponseSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

// Synthetic church facts; none of them belongs to a real place.
const facts = {
  "church.address": "Example Hall, Example City",
  "church.mapUrl": "https://maps.example.org/?q=example-hall",
  "church.contactPhone": "(555) 010-0100",
  "church.contactEmail": "office@example.org"
};

async function patchSetting(
  app: TestApp,
  accessToken: string,
  key: string,
  value: unknown
) {
  return app.inject({
    method: "PATCH",
    url: `/v1/admin/settings/${key}`,
    headers: { authorization: `Bearer ${accessToken}` },
    payload: { value }
  });
}

async function landing(app: TestApp, locale: string) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/public/landing?locale=${locale}`
    }),
    publicLandingResponseSchema,
    `public landing ${locale}`
  );
}

describe("public landing church facts", () => {
  it("derives the address, map link and contact links from the church profile", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const empty = await landing(app, "en");
    expect(empty.service.facts).toEqual([]);
    expect(empty.service.actions).toEqual([]);
    expect(empty.contact.address).toBe("");
    expect(empty.contact.links).toEqual([]);

    for (const [key, value] of Object.entries(facts)) {
      const response = await patchSetting(app, accessToken, key, `  ${value} `);
      expect(response.statusCode).toBe(200);
      expect(expectResponseData(response, appSettingSchema).value).toBe(value);
    }
    const serviceTime = {
      id: "sunday-worship",
      label: "Sunday worship 10:00 AM",
      iconName: "mdi-clock-outline",
      sort: 0
    };
    const serviceResponse = await patchSetting(
      app,
      accessToken,
      "publicLanding.en.service",
      { ...serviceSetting(empty), facts: [serviceTime] }
    );
    expect(serviceResponse.statusCode).toBe(200);

    const english = await landing(app, "en");
    expect(english.service.facts).toEqual([
      serviceTime,
      {
        id: "church-address",
        label: facts["church.address"],
        iconName: "mdi-map-marker-outline",
        sort: 0
      }
    ]);
    expect(english.service.actions).toEqual([
      expect.objectContaining({
        id: "church-map",
        kind: "map",
        title: "Get directions",
        href: facts["church.mapUrl"],
        target: "new_tab"
      })
    ]);
    expect(english.contact.address).toBe(facts["church.address"]);
    expect(english.contact.links.map((link) => link.kind)).toEqual([
      "map",
      "phone",
      "email"
    ]);
    const [, phone, email] = english.contact.links;
    expect(phone).toMatchObject({ title: "(555) 010-0100", subtitle: "Call" });
    expect(phone?.href.startsWith("tel:")).toBe(true);
    expect(phone?.href.slice("tel:".length)).toBe("5550100100");
    expect(email).toMatchObject({
      title: "office@example.org",
      subtitle: "Email",
      href: "mailto:office@example.org"
    });

    // Every locale reads the same facts with its own labels.
    const chinese = await landing(app, "zh-Hans");
    expect(chinese.service.facts.at(-1)?.label).toBe(facts["church.address"]);
    expect(chinese.service.actions[0]?.title).toBe("查看地图");
    expect(chinese.contact.links.map((link) => link.subtitle)).toEqual([
      facts["church.address"],
      "打电话",
      "发邮件"
    ]);
    const spanish = await landing(app, "es");
    expect(spanish.service.actions[0]?.title).toBe("Cómo llegar");
    // The service time is localized copy: only English has one.
    expect(spanish.service.facts.map((fact) => fact.id)).toEqual([
      "church-address"
    ]);

    // The App reads the very same settings.
    const appSettings = expectResponseData(
      await app.inject({ method: "GET", url: "/v1/settings/public?limit=200" }),
      appSettingListResponseSchema,
      "public app settings"
    );
    for (const [key, value] of Object.entries(facts)) {
      expect(appSettings.items.find((item) => item.key === key)?.value).toBe(
        value
      );
    }
    await harness.close();
  });

  it("puts the church contact links before the stored social links", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const before = await landing(app, "zh-Hans");
    const social = {
      id: "contact-video",
      title: "Video channel",
      subtitle: null,
      href: "https://video.example.org/church",
      iconName: "mdi-play-circle-outline",
      kind: "external_link",
      target: "new_tab",
      sort: 100
    };
    expect(
      (
        await patchSetting(app, accessToken, "publicLanding.contact", {
          ...contactSetting(before),
          links: [social]
        })
      ).statusCode
    ).toBe(200);
    expect(
      (
        await patchSetting(
          app,
          accessToken,
          "church.contactEmail",
          facts["church.contactEmail"]
        )
      ).statusCode
    ).toBe(200);

    const after = await landing(app, "zh-Hans");
    expect(after.contact.links.map((link) => link.id)).toEqual([
      "church-email",
      "contact-video"
    ]);
    expect(Date.parse(after.updatedAt)).toBeGreaterThan(
      Date.parse(before.updatedAt)
    );

    // Clearing a fact takes it off the site.
    expect(
      (await patchSetting(app, accessToken, "church.contactEmail", "")).statusCode
    ).toBe(200);
    expect((await landing(app, "zh-Hans")).contact.links.map((link) => link.id))
      .toEqual(["contact-video"]);
    await harness.close();
  });

  it("refuses church contact values the site and the App could not open", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    for (const [key, value] of [
      ["church.mapUrl", "javascript:alert(1)"],
      ["church.mapUrl", "maps.example.org"],
      ["church.contactPhone", "call the office"],
      ["church.contactPhone", "12"],
      ["church.contactEmail", "office.example.org"],
      ["church.address", { street: "Example Hall" }]
    ] as const) {
      const response = await patchSetting(app, accessToken, key, value);
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({
        code: "setting_value_invalid",
        evidence: { settingKey: key }
      });
    }
    await harness.close();
  });

  it("keeps church facts out of the landing settings", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const current = await landing(app, "zh-Hans");
    const link = (kind: string, href: string) => ({
      id: `contact-${kind}`,
      title: "Contact",
      subtitle: null,
      href,
      iconName: "mdi-link-variant",
      kind,
      target: "same_tab",
      sort: 0
    });

    for (const [key, value] of [
      [
        "publicLanding.contact",
        { ...contactSetting(current), links: [link("phone", "5550100")] }
      ],
      [
        "publicLanding.es.contact",
        {
          ...contactSetting(current),
          links: [link("external_link", "mailto:office@example.org")]
        }
      ],
      [
        "publicLanding.service",
        {
          ...serviceSetting(current),
          actions: [link("map", "https://maps.example.org/")]
        }
      ],
      [
        "publicLanding.entrance",
        {
          ...current.entrance,
          actions: [link("anchor", "javascript:void(0)")]
        }
      ]
    ] as const) {
      const response = await patchSetting(app, accessToken, key, value);
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({
        code: "setting_value_invalid",
        evidence: { settingKey: key }
      });
    }
    await harness.close();
  });
});

type Landing = Awaited<ReturnType<typeof landing>>;

function serviceSetting(content: Landing) {
  const { imageUrl: _imageUrl, actions: _actions, ...setting } =
    content.service;
  return setting;
}

function contactSetting(content: Landing) {
  const { address: _address, ...setting } = content.contact;
  return setting;
}
