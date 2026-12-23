import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

import type { AppDbOrTransaction } from "../db/client.js";
import type {
  RateLimitConsumeResult,
  RateLimitStore,
  RateLimitWindow
} from "./rate_limit_store.js";

type PostgresRateLimitStoreOptions = {
  /** Minimum time between expired-row cleanups from this process. */
  pruneIntervalMs?: number;
  onPruneError?: (error: unknown) => void;
};

type ConsumeRow = {
  count: number | string;
  reset_at: Date | string;
};

const defaultPruneIntervalMs = 60_000;

/**
 * Postgres-backed fixed windows shared by every API process.
 *
 * Keys are hashed before storage so emails, IPs, and installation ids never
 * land in the table. One atomic upsert both starts an expired window and
 * increments the active one, so concurrent processes cannot double-admit.
 */
export class PostgresRateLimitStore implements RateLimitStore {
  private readonly pruneIntervalMs: number;
  private lastPrunedAtMs = 0;

  constructor(
    private readonly db: AppDbOrTransaction,
    private readonly options: PostgresRateLimitStoreOptions = {}
  ) {
    this.pruneIntervalMs = options.pruneIntervalMs ?? defaultPruneIntervalMs;
  }

  async consume(
    key: string,
    window: RateLimitWindow,
    nowMs: number
  ): Promise<RateLimitConsumeResult> {
    const now = new Date(nowMs).toISOString();
    const resetAt = new Date(nowMs + window.windowMs).toISOString();
    const result = await this.db.execute<ConsumeRow>(sql`
      insert into rate_limit_buckets (key_hash, count, reset_at)
      values (${hashKey(key)}, 1, ${resetAt}::timestamptz)
      on conflict (key_hash) do update set
        count = case
          when rate_limit_buckets.reset_at <= ${now}::timestamptz then 1
          else least(rate_limit_buckets.count + 1, ${window.limit + 1})
        end,
        reset_at = case
          when rate_limit_buckets.reset_at <= ${now}::timestamptz
            then excluded.reset_at
          else rate_limit_buckets.reset_at
        end
      returning count, reset_at
    `);
    const row = result.rows[0];
    if (!row) {
      throw new Error("Rate limit upsert returned no row.");
    }
    await this.pruneExpired(nowMs);
    return {
      count: Number(row.count),
      resetAtMs: new Date(row.reset_at).getTime()
    };
  }

  async reset(key: string) {
    await this.db.execute(
      sql`delete from rate_limit_buckets where key_hash = ${hashKey(key)}`
    );
  }

  private async pruneExpired(nowMs: number) {
    if (nowMs - this.lastPrunedAtMs < this.pruneIntervalMs) {
      return;
    }
    this.lastPrunedAtMs = nowMs;
    try {
      await this.db.execute(sql`
        delete from rate_limit_buckets
        where reset_at <= ${new Date(nowMs).toISOString()}::timestamptz
      `);
    } catch (error) {
      // Cleanup is maintenance only; the next interval retries it.
      this.options.onPruneError?.(error);
    }
  }
}

function hashKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}
