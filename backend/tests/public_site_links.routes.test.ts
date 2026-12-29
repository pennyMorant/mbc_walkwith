import {
  adminAndroidTestAppResponseSchema,
  publicLandingResponseSchema
} from "@mbc/api-contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AndroidAppService } from "../src/modules/app-releases/android_app.service.js";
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
  let settings: InMemorySettingsRepository;
  const store = vi.fn(async (key: string) => `https://media.example.org/${key}`);
  const visitor = (status = 200, size = apk.length) =>
    (async () =>
      new Response(null, {
        status,
        headers: { "content-length": String(size) }
      })) as unknown as typeof fetch;

  beforeEach(() => {
    settings = new InMemorySettingsRepository(new InMemoryAuditRepository());
    store.mockClear();
  });

  const service = (open = visitor()) =>
    new AndroidAppService(settings, () => store, open);
  const publish = async (
    name: string,
    { content = apk, open = visitor() } = {}
  ) => service(open).publish({ name, content }, null);

  it("offers the file on the site, until the App is on Google Play", async () => {
    await publish("walkwith-1.0.0-1.apk");
    expect((await getPublicAppDownloads(settings)).androidTest).toEqual({
      version: "1.0.0",
      sizeBytes: 1000,
      url: expect.stringMatching(
        /^https:\/\/media\.example\.org\/app\/[0-9a-f]{12}\/walkwith-1\.0\.0-1\.apk$/
      )
    });

    await publish("walkwith-1.0.1-2.apk");
    expect((await getPublicAppDownloads(settings)).androidTest!.version).toBe("1.0.1");

    await settings.update("app.googlePlayUrl", {
      value: "https://play.google.com/store/apps/details?id=example"
    });
    expect((await getPublicAppDownloads(settings)).androidTest).toBeNull();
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

  it("can be taken off the site again", async () => {
    await publish("walkwith-1.0.0-1.apk");
    await service().withdraw(null);
    expect((await getPublicAppDownloads(settings)).androidTest).toBeNull();
    expect(await service().current()).toBeNull();

    // The same build may come back; a lower one is refused by phones.
    const again = await publish("walkwith-1.0.0-1.apk", {
      content: Buffer.concat([apk, Buffer.from("x")]),
      open: visitor(200, apk.length + 1)
    });
    expect(again.url).not.toBe(
      (await store.mock.results[0]!.value) as string
    );
    await publish("walkwith-1.0.2-3.apk");
    await service().withdraw(null);
    await expect(publish("walkwith-1.0.1-2.apk")).rejects.toThrow("not newer");
  });

  it("does not let a slow upload replace a newer one", async () => {
    let release = () => {};
    store.mockImplementationOnce(
      (key: string) =>
        new Promise((resolve) => {
          release = () => resolve(`https://media.example.org/${key}`);
        })
    );
    const slow = publish("walkwith-1.0.1-3.apk");
    await vi.waitFor(() => expect(store).toHaveBeenCalledTimes(1));
    await publish("walkwith-1.0.2-4.apk");
    release();
    await expect(slow).rejects.toThrow("not newer");
    expect((await service().current())!.version).toBe("1.0.2");
  });

  it("says when the storage does not answer", async () => {
    store.mockRejectedValueOnce(new Error("no route"));
    await expect(publish("walkwith-1.0.0-1.apk")).rejects.toMatchObject({
      code: "android_app_not_stored",
      statusCode: 502
    });
    expect(await service().current()).toBeNull();
  });
});

describe("the upload in the admin settings", () => {
  it("is for owners, and says what is wrong with a file", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const send = (
      method: "GET" | "POST" | "DELETE",
      token: string | null,
      name = "",
      type = "application/vnd.android.package-archive"
    ) =>
      app.inject({
        method,
        url: "/v1/admin/android-test-app",
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(method === "POST"
            ? { "content-type": type, "x-file-name": encodeURIComponent(name) }
            : {})
        },
        ...(method === "POST"
          ? { payload: Buffer.from([0x50, 0x4b, 3, 4, 0]) }
          : {})
      });

    await app.inject({
      method: "POST",
      url: "/v1/admin/users",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        email: "synthetic-admin@example.com",
        name: "Synthetic Admin",
        role: "admin",
        password: "synthetic-password"
      }
    });
    const admin = await app.inject({
      method: "POST",
      url: "/v1/admin/auth/login",
      payload: {
        email: "synthetic-admin@example.com",
        password: "synthetic-password"
      }
    });
    const adminToken = admin.json().data.accessToken as string;
    expect((await send("GET", null)).statusCode).toBe(401);
    expect((await send("GET", adminToken)).statusCode).toBe(200);
    expect(
      (await send("POST", adminToken, "walkwith-1.0.0-1.apk")).statusCode
    ).toBe(403);
    expect((await send("DELETE", adminToken)).statusCode).toBe(403);

    for (const type of [
      "application/vnd.android.package-archive",
      "application/octet-stream"
    ]) {
      const named = await send("POST", accessToken, "测试 (1).apk", type);
      expect(named.statusCode).toBe(400);
      expect(named.json().error.code).toBe("android_app_name_invalid");
    }
    // The file is right; this backend has no public storage.
    const stored = await send("POST", accessToken, "walkwith-1.0.0-1.apk");
    expect(stored.statusCode).toBe(503);
    expect(stored.json().error.code).toBe("android_app_storage_missing");

    expectResponseData(
      await send("DELETE", accessToken),
      adminAndroidTestAppResponseSchema,
      "withdrawn"
    );
    expect((await send("GET", accessToken)).json().data).toEqual({
      release: null
    });
    await harness.close();
  });
});
