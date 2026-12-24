import { describe, expect, test } from "bun:test";
import { nextTick, ref } from "vue";

import { useTaskFold } from "../src/core/ui/use_task_fold";

describe("maintenance task lists", () => {
  test("stay folded while nothing needs a person", () => {
    expect(useTaskFold(() => false).value).toBe(false);
  });

  test("open when a task fails and stay open once it is retried", async () => {
    const failed = ref(0);
    const open = useTaskFold(() => failed.value > 0);
    failed.value = 1;
    await nextTick();
    expect(open.value).toBe(true);
    failed.value = 0;
    await nextTick();
    expect(open.value).toBe(true);
  });
});

describe("the cleanup cards", () => {
  const read = (path: string) =>
    Bun.file(new URL(`../src/features/${path}`, import.meta.url)).text();

  test("open for any load or refresh error, and one button folds both ways", async () => {
    const media = await read("media/components/MediaCleanupCard.vue");
    const audio = await read("sermons/components/SermonAudioCleanupCard.vue");
    expect(media).toContain('props.errorMessage !== "" || props.refreshErrorMessage !== ""');
    for (const card of [media, audio]) {
      expect(card).toContain('@click="open = !open"');
      expect(card).toContain('status.value === "failed"');
    }
  });
});
