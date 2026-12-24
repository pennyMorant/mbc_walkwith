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
