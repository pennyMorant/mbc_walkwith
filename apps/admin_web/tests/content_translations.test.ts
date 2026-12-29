import { useListQueryHarness } from "./support/list_query_harness";

import { beforeEach, expect, test } from "bun:test";
import { createPinia, setActivePinia } from "pinia";

const { mount, settle } = useListQueryHarness();

const savedMeanwhile =
  "Someone saved this translation while the automatic one was being made. Theirs was kept.";
let stored: Array<Record<string, unknown>>;
let autoTranslations: string[];
let confirmations: number;
let writes: Array<{ id: string; locale: string; body: Record<string, unknown> }>;
/** What the backend answers a write with. */
let answerWrite: (locale: string) => Response | Promise<Response>;

function translation(locale: string, source: "admin" | "ai") {
  return {
    locale,
    sourceVersion: 3,
    source,
    provider: null,
    model: null,
    fields: { title: `${source} ${locale}` },
    updatedAt: "2026-06-01T12:00:00.000Z"
  };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function conflict(code: string) {
  return json(409, {
    error: {
      code,
      category: "state_conflict",
      sourceLayer: "feature",
      message: "Synthetic conflict.",
      recoverable: true,
      retryable: false,
      nextAction: "reload",
      traceId: "trace-1"
    }
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
  stored = [];
  autoTranslations = [];
  confirmations = 0;
  writes = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const { pathname } = new URL(String(input instanceof Request ? input.url : input));
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method === "GET") return json(200, { data: { items: stored } });
    const [id, locale] = pathname.split("/life_post/")[1]!.split("/") as [string, string];
    writes.push({ id, locale, body: JSON.parse(String(init?.body)) });
    if (pathname.endsWith("/auto-translate")) autoTranslations.push(locale);
    return answerWrite(locale);
  }) as typeof fetch;
});

async function mountTranslations(
  resource = () => ({ type: "life_post" as const, id: "post-1", revision: 3 }),
  onStored = () => {}
) {
  const { useContentTranslations } = await import(
    "../src/features/content-localization/composables/use_content_translations"
  );
  const { useI18n } = await import("../src/core/i18n/i18n");
  const translations = mount(() =>
    useContentTranslations({
      resource,
      t: useI18n().t,
      confirmOverwrite: () => {
        confirmations += 1;
        return false;
      },
      hasDraft: () => false,
      onStored
    })
  );
  await settle(30);
  return translations;
}

/** An admin saves the translation while the automatic one is made. */
function saveMeanwhile(locale: string) {
  stored = [translation(locale, "admin")];
  return conflict("content_localization_translation_changed");
}

test("a translation saved meanwhile is named, and the next try asks before overwriting it", async () => {
  answerWrite = saveMeanwhile;
  const translations = await mountTranslations();

  translations.generate("en");
  await settle(50);
  expect(translations.actionError.value).toBe(savedMeanwhile);
  expect(translations.translationState("en")).toBe("ready");
  expect(confirmations).toBe(0);

  translations.generate("en");
  await settle(30);
  expect(confirmations).toBe(1);
  expect(autoTranslations).toEqual(["en"]);
});

test("Generate missing says why a language failed and reads the list again", async () => {
  answerWrite = saveMeanwhile;
  const translations = await mountTranslations();

  await translations.generateMissing(["en"]);
  expect(translations.actionError.value).toContain(savedMeanwhile);
  expect(translations.translationState("en")).toBe("ready");

  await translations.generateMissing(["en"]);
  expect(autoTranslations).toEqual(["en"]);
});

test("a manual save that fails says so", async () => {
  answerWrite = () => conflict("content_localization_source_changed");
  const translations = await mountTranslations();

  translations.save("en", { title: "Prayer Night" });
  await settle(30);
  expect(translations.actionError.value).not.toBe("");
});

/** Opens post 2 while the first write for post 1 waits for its answer. */
async function openAnotherWhileWriting(answer: (locale: string) => Response) {
  let id = "post-1";
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  answerWrite = async (locale) => {
    await held;
    return answer(locale);
  };
  const stored: string[] = [];
  const translations = await mountTranslations(
    () => ({ type: "life_post", id, revision: id === "post-1" ? 3 : 8 }),
    () => void stored.push(id)
  );
  return {
    translations,
    stored,
    async openAnother() {
      await settle();
      id = "post-2";
      release();
      await settle(60);
    }
  };
}

test("Generate missing goes on for the record it was started for", async () => {
  const { translations, openAnother } = await openAnotherWhileWriting((locale) =>
    json(200, { data: translation(locale, "ai") })
  );
  void translations.generateMissing(["en", "es", "zh-Hant"]);
  await openAnother();
  expect(writes).toEqual(
    ["en", "es", "zh-Hant"].map((locale) => ({
      id: "post-1",
      locale,
      body: { sourceVersion: 3 }
    }))
  );
});

test("a translation answered after another record was opened is not shown there", async () => {
  const { translations, stored, openAnother } = await openAnotherWhileWriting(
    (locale) => json(200, { data: translation(locale, "ai") })
  );
  void translations.generate("en");
  await openAnother();
  expect(stored).toEqual([]);
});

test("a translation that fails after another record was opened is told in a toast", async () => {
  const { useAdminToast } = await import("../src/core/ui/use_admin_toast");
  const toast = useAdminToast();
  toast.dismiss();
  const { translations, openAnother } = await openAnotherWhileWriting(() =>
    conflict("content_localization_source_changed")
  );
  translations.save("en", { title: "Prayer Night" });
  await openAnother();
  expect(translations.actionError.value).toBe("");
  expect(toast.state.value).toMatchObject({ open: true, tone: "error" });
});
