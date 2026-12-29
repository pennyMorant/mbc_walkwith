import { publicLandingResponseSchema } from "@mbc/api-contracts";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { publishAndroidApp } from "../src/modules/app-releases/publish_android_app.js";
import { getPublicAppDownloads } from "../src/modules/public/public_site_links.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemorySettingsRepository } from "../src/modules/settings/in-memory-settings.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

describe("the site's store links and social accounts", () => {
  it("shows what the settings hold, in every language, and nothing by default", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const save = (key: string, value: unknown) =>
      app.inject({
        method: "PATCH",
        url: `/v1/admin/settings/${key}`,
        headers: { authorization: `Bearer ${accessToken}` },
        payload: { value }
      });
    const landing = async (locale: string) =>
      expectResponseData(
        await app.inject({ url: `/v1/public/landing?locale=${locale}` }),
        publicLandingResponseSchema,
        "landing"
      );

    expect(await landing("en")).toMatchObject({
      appDownloads: { appStoreUrl: null, googlePlayUrl: null, androidTest: null },
      social: { youtubeUrl: null, facebookUrl: null, instagramUrl: null, wechatId: null }
    });

    const store = "https://apps.apple.com/us/app/example/id1";
    expect((await save("app.appStoreUrl", ` ${store} `)).statusCode).toBe(200);
    expect((await save("social.wechatId", "example-church")).statusCode).toBe(200);
    for (const locale of ["en", "zh-Hans"]) {
      expect(await landing(locale)).toMatchObject({
        appDownloads: { appStoreUrl: store },
        social: { wechatId: "example-church" }
      });
    }
    expect((await save("app.appStoreUrl", "")).statusCode).toBe(200);
    expect((await landing("en")).appDownloads.appStoreUrl).toBeNull();
    await harness.close();
  });

  it("refuses a link to somewhere else", async () => {
    const harness = await buildTestApp();
    const { accessToken } = await login(harness.app);
    for (const [key, value] of [
      ["app.googlePlayUrl", "https://apps.apple.com/us/app/example/id1"],
      ["app.appStoreUrl", "http://apps.apple.com/us/app/example/id1"],
      ["app.appStoreUrl", "https://apps.apple.com.example.org/app"],
      ["social.youtubeUrl", "javascript:alert(1)"],
      ["social.facebookUrl", "example"],
      ["social.wechatId", 5],
      // Written with its file, never by hand.
      ["app.androidTest", { version: "1.0.0" }]
    ] as const) {
      const answer = await harness.app.inject({
        method: "PATCH",
        url: `/v1/admin/settings/${key}`,
        headers: { authorization: `Bearer ${accessToken}` },
        payload: { value }
      });
      expect(answer.statusCode, `${key} ${String(value)}`).toBe(
        key === "app.androidTest" ? 404 : 400
      );
    }
    await harness.close();
  });
});

describe("publishing an Android test version", () => {
  const apk = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(996)]);
  let folder: string;
  let settings: InMemorySettingsRepository;
  const store = vi.fn(async (key: string) => `https://media.example.org/${key}`);
  const visitor = (status = 200, size = apk.length) =>
    (async () =>
      new Response(null, {
        status,
        headers: { "content-length": String(size) }
      })) as unknown as typeof fetch;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "mbc-app-"));
    settings = new InMemorySettingsRepository(new InMemoryAuditRepository());
    store.mockClear();
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  async function publish(name: string, { content = apk, open = visitor() } = {}) {
    const path = join(folder, name);
    await writeFile(path, content);
    return publishAndroidApp(path, settings, store, open);
  }

  it("offers the file on the site, until the App is on Google Play", async () => {
    await publish("walkwith-1.0.0-1.apk");
    const service = { getByKey: (key: string) => settings.getByKey(key) };
    expect((await getPublicAppDownloads(service)).androidTest).toEqual({
      version: "1.0.0",
      sizeBytes: 1000,
      url: "https://media.example.org/app/walkwith-1.0.0-1.apk"
    });

    await publish("walkwith-1.0.1-2.apk");
    expect((await getPublicAppDownloads(service)).androidTest!.version).toBe("1.0.1");

    await settings.update("app.googlePlayUrl", {
      value: "https://play.google.com/store/apps/details?id=example"
    });
    expect((await getPublicAppDownloads(service)).androidTest).toBeNull();
  });

  it("keeps the version before when the new one is not right", async () => {
    await publish("walkwith-1.0.0-2.apk");
    await expect(publish("app-release.apk")).rejects.toThrow("not named like");
    await expect(publish("walkwith-1.0.1-2.apk")).rejects.toThrow("not newer");
    await expect(
      publish("walkwith-1.0.1-3.apk", { content: Buffer.from("<html>") })
    ).rejects.toThrow("not an Android app");
    expect(store).toHaveBeenCalledTimes(1);
    await expect(
      publish("walkwith-1.0.1-3.apk", { open: visitor(404) })
    ).rejects.toThrow("HTTP 404");
    await expect(
      publish("walkwith-1.0.1-3.apk", { open: visitor(200, 5) })
    ).rejects.toThrow("does not give the file");
    expect((await settings.getByKey("app.androidTest"))!.value).toMatchObject({
      version: "1.0.0"
    });
  });
});
