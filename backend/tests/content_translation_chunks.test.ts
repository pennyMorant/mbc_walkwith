import { describe, expect, it, vi } from "vitest";

import type { AiService } from "../src/modules/ai/ai.service.js";
import type { ContentLocalizationService } from "../src/modules/content-localization/content-localization.service.js";
import { ContentTranslationService } from "../src/modules/content-localization/content_translation.service.js";
import { InMemoryContentTranslationChunkRepository } from "../src/modules/content-localization/in_memory_content_translation_chunk.repository.js";

describe("long text sent for translation", () => {
  it("is cut between characters and put together again whole", async () => {
    // 3000 code units, where a chunk ends, falls inside an emoji.
    const body = `a${"😀".repeat(4_000)}`;
    const sent: string[] = [];
    const saveGenerated = vi.fn(async () => ({}));
    const service = new ContentTranslationService(
      { list: async () => [], saveGenerated } as unknown as ContentLocalizationService,
      new InMemoryContentTranslationChunkRepository(),
      {
        translateContent: async (_: string, fields: Record<string, string>) => {
          sent.push(...Object.values(fields));
          return { fields, usage: {}, latencyMs: 1 };
        }
      } as unknown as AiService
    );

    await service.generate({
      resourceType: "life_post",
      resourceId: "synthetic-post",
      locale: "es",
      sourceVersion: 1,
      fields: { body },
      actorAdminUserId: "synthetic-admin"
    });

    expect(sent.length).toBeGreaterThan(1);
    for (const chunk of sent) {
      expect(chunk).not.toMatch(/\p{Surrogate}/u);
      expect(chunk.length).toBeLessThanOrEqual(3_000);
    }
    expect(saveGenerated).toHaveBeenCalledWith(
      "life_post",
      "synthetic-post",
      expect.objectContaining({ fields: { body } }),
      "synthetic-admin",
      expect.anything()
    );
  });
});
