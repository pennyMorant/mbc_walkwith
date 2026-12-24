import { describe, expect, test } from "bun:test";

import { discipleshipJourneyFilterStatusItems } from "../src/features/discipleship/discipleship_presenters";

const t = (key: string) => key;

describe("discipleship presenters", () => {
  test("the journey status filter names its every-journey value first", () => {
    const items = discipleshipJourneyFilterStatusItems(t);

    expect(items[0]).toEqual({ title: "common.all", value: "" });
    expect(items.slice(1).map((item) => item.value)).toEqual(["draft", "active", "paused", "archived"]);
  });
});
