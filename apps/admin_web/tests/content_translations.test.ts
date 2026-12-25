import { useListQueryHarness } from "./support/list_query_harness";

import { beforeEach, expect, test } from "bun:test";
import { createPinia, setActivePinia } from "pinia";

const { mount, settle } = useListQueryHarness();

const savedMeanwhile =
  "Someone saved this translation while the automatic one was being made. Theirs was kept.";
let stored: Array<Record<string, unknown>>;
let autoTranslations: string[];
let confirmations: number;
/** What the backend answers a write with. */
let answerWrite: (locale: string) => Response;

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
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const { pathname } = new URL(String(input instanceof Request ? input.url : input));
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method === "GET") return json(200, { data: { items: stored } });
    const locale = pathname.split("/post-1/")[1]!.split("/")[0]!;
    if (pathname.endsWith("/auto-translate")) autoTranslations.push(locale);
    return answerWrite(locale);
  }) as typeof fetch;
});

async function mountTranslations() {
  const { useContentTranslations } = await import(
    "../src/features/content-localization/composables/use_content_translations"
  );
  const { useI18n } = await import("../src/core/i18n/i18n");
  const translations = mount(() =>
    useContentTranslations({
      resource: () => ({ type: "life_post", id: "post-1", revision: 3 }),
      t: useI18n().t,
      confirmOverwrite: () => {
        confirmations += 1;
        return false;
      },
      onGenerated: () => {}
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
