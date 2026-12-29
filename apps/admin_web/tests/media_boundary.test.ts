import { describe, expect, test } from "bun:test";

describe("admin media boundary", () => {
  test("uses media permissions, API helpers, and the landing editors", async () => {
    const [router, navigation, shell, page, api, landingEditor] =
      await Promise.all([
        Bun.file(new URL("../src/router.ts", import.meta.url)).text(),
        Bun.file(
          new URL(
            "../src/core/navigation/admin_navigation.ts",
            import.meta.url
          )
        ).text(),
        Bun.file(
          new URL("../src/layouts/AdminShell.vue", import.meta.url)
        ).text(),
        Bun.file(
          new URL("../src/features/media/pages/MediaPage.vue", import.meta.url)
        ).text(),
        Bun.file(new URL("../src/core/api/media.ts", import.meta.url)).text(),
        Bun.file(
          new URL(
            "../src/features/settings/components/PublicLandingStructuredEditor.vue",
            import.meta.url
          )
        ).text()
      ]);

    expect(router).toContain('path: "/media"');
    expect(router).toContain('meta: adminPageMeta("media:read")');
    expect(navigation).toContain('permission: "media:read"');
    expect(shell).toContain("authStore.can(item.permission)");
    expect(page).toContain("MediaLibraryCard");
    expect(page).toContain("MediaCleanupCard");
    expect(api).toContain("listMediaAssets");
    expect(api).toContain("listMediaAssetUsages");
    expect(api).toContain("updateMediaAsset");
    expect(api).toContain("apiClient.patchData");
    expect(landingEditor).toContain("PublicLandingHeroEditor");
    expect(landingEditor).toContain("PublicLandingServiceEditor");
  });
});
