import { describe, expect, it } from "vitest";

import { AiRateLimiter } from "../src/modules/ai/ai-rate-limiter.js";
import { InMemoryRateLimitStore } from "../src/shared/http/rate_limit_store.js";

describe("AiRateLimiter", () => {
  it("prunes expired actor buckets during later checks", async () => {
    const store = new InMemoryRateLimitStore();
    const limiter = new AiRateLimiter({
      windowMs: 1000,
      adminLimit: 1,
      memberLimit: 1,
      store
    });

    expect((await limiter.check("member", "member-a", 0)).allowed).toBe(true);
    expect(store.bucketCountForTest()).toBe(1);

    expect((await limiter.check("member", "member-b", 1001)).allowed).toBe(true);

    expect(store.bucketCountForTest()).toBe(1);
  });

  it("keeps active buckets while pruning only expired buckets", async () => {
    const store = new InMemoryRateLimitStore();
    const limiter = new AiRateLimiter({
      windowMs: 1000,
      adminLimit: 2,
      memberLimit: 2,
      store
    });

    expect((await limiter.check("member", "member-a", 500)).allowed).toBe(true);
    expect((await limiter.check("member", "member-b", 900)).allowed).toBe(true);

    expect((await limiter.check("member", "member-c", 1501)).allowed).toBe(true);

    expect(store.bucketCountForTest()).toBe(2);
  });

  it("keeps admin and member scopes in separate buckets of one shared store", async () => {
    const limiter = new AiRateLimiter({
      windowMs: 1000,
      adminLimit: 1,
      memberLimit: 1,
      store: new InMemoryRateLimitStore()
    });

    expect((await limiter.check("admin", "same-id", 0)).allowed).toBe(true);
    expect((await limiter.check("member", "same-id", 0)).allowed).toBe(true);
    expect((await limiter.check("admin", "same-id", 0)).allowed).toBe(false);
  });
});
