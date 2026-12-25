import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  bibleKnowledgeListQuerySchema,
  textListCursorSchema,
  type BibleKnowledgeListQuery,
  type BibleKnowledgeUpsertRequest
} from "@mbc/api-contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { BibleKnowledgeRepository } from "../src/modules/bible-knowledge/bible-knowledge.repository.js";
import { InMemoryBibleKnowledgeRepository } from "../src/modules/bible-knowledge/in-memory-bible-knowledge.repository.js";
import { PostgresBibleKnowledgeRepository } from "../src/modules/bible-knowledge/postgres-bible-knowledge.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { bibleKnowledgeEntities } from "../src/shared/db/schema/bible_knowledge.js";
import {
  decodeTextListCursor,
  encodeTextListCursor
} from "../src/shared/pagination/text_list_cursor.js";
import { buildTestApp, login } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// In list order: names by their bytes, then ids. Three share a name; the
// last two sort the other way by UTF-16 unit, the order of a JavaScript
// comparison. A cursor carries the separator, spaces and quotes unharmed.
const ordered = [
  ["Aaron", "aaron"],
  ["John", "john-a"],
  ["John", "john-b~elder"],
  ["John", "john-c"],
  ["Simon ~ \"Peter\" %7E", "peter"],
  ["aaron", "aaron-lower"],
  ["约翰", "yuehan"],
  ["\uFF21", "fullwidth"],
  ["\u{1F54A}", "dove"]
] as const;
// Neither the list's order nor its reverse.
const written = [4, 1, 8, 3, 0, 7, 2, 6, 5].map((index) => ordered[index]!);

function entity(
  locale: string,
  [name, id]: readonly [string, string],
  type: "person" | "place" = "person"
): BibleKnowledgeUpsertRequest {
  return {
    id,
    type,
    locale,
    translationId: "web",
    name,
    category: "Synthetic",
    summary: "Synthetic",
    description: "Synthetic",
    sections: [],
    aliases: [],
    verseAliases: {},
    status: "published"
  };
}

async function expectEveryEntityOnce(
  repository: BibleKnowledgeRepository,
  locale: string
) {
  for (const row of written) {
    await repository.create(entity(locale, row), null);
  }
  await repository.create(entity(locale, ["John", "john-b"], "place"), null);

  for (const limit of [1, 2, 100]) {
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      // Every cursor a page returns is one the request schema accepts.
      const query: BibleKnowledgeListQuery =
        bibleKnowledgeListQuerySchema.parse({
          locale,
          type: "person",
          limit,
          cursor
        });
      const page = await repository.list(query);
      expect(page.items.length).toBeLessThanOrEqual(limit);
      seen.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor && seen.length <= written.length);
    expect(seen, `limit ${limit}`).toEqual(ordered.map(([, id]) => id));
  }
}

describe("text list cursors", () => {
  it("carry any text and id, and refuse what is not a cursor", () => {
    for (const [text, id] of ordered) {
      const cursor = encodeTextListCursor({ text, id });
      expect(textListCursorSchema.safeParse(cursor).success, cursor).toBe(true);
      expect(decodeTextListCursor(cursor)).toEqual({ text, id });
    }
    for (const cursor of ["", "John", "John~", "a~b~c", "%E4~a", "%00~a"]) {
      expect(textListCursorSchema.safeParse(cursor).success, cursor).toBe(
        false
      );
    }
  });

  it("are refused as malformed by the Bible knowledge lists", async () => {
    const harness = await buildTestApp();
    try {
      const { accessToken } = await login(harness.app);
      for (const url of [
        "/v1/bible-knowledge",
        "/v1/admin/bible-knowledge"
      ]) {
        const response = await harness.app.inject({
          method: "GET",
          url: `${url}?cursor=${encodeURIComponent("%E4~a")}`,
          headers: { authorization: `Bearer ${accessToken}` }
        });
        expect(response.statusCode, url).toBe(400);
        expect(response.json().error.code).toBe("validation_failed");
      }
    } finally {
      await harness.close();
    }
  });
});

describe("Bible knowledge list pages in memory", () => {
  it("list every entity once, by name", async () => {
    await expectEveryEntityOnce(
      new InMemoryBibleKnowledgeRepository(new InMemoryAuditRepository()),
      `t-${randomUUID()}`
    );
  });
});

describeIfDatabase("Bible knowledge list pages in Postgres", () => {
  const managed = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;

  beforeAll(async () => {
    await execFileAsync("bun", ["run", "db:migrate"], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl! }
    });
  });

  afterAll(async () => {
    await managed?.close();
  });

  it("list every entity once, by name", async () => {
    const db = managed!.db;
    const locale = `t-${randomUUID()}`;
    try {
      await expectEveryEntityOnce(
        new PostgresBibleKnowledgeRepository(db),
        locale
      );
    } finally {
      await db
        .delete(bibleKnowledgeEntities)
        .where(eq(bibleKnowledgeEntities.locale, locale));
    }
  });
});
