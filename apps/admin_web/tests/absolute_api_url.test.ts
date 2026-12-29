import { describe, expect, test } from "bun:test";

import { absoluteApiUrl } from "../src/core/config/env";

const page = "https://church.example.org/admin/sermons";

describe("absoluteApiUrl", () => {
  test("uses the page's own site when the API address is a path", () => {
    expect(absoluteApiUrl("/v1/media/a.mp3", page, "/v1")).toBe(
      "https://church.example.org/v1/media/a.mp3"
    );
  });

  test("uses the API's site when it has one", () => {
    expect(
      absoluteApiUrl("/v1/media/a.mp3", page, "https://api.example.org/v1")
    ).toBe("https://api.example.org/v1/media/a.mp3");
  });

  test("keeps an address that is already complete", () => {
    expect(absoluteApiUrl("https://media.example.org/a.mp3", page, "/v1")).toBe(
      "https://media.example.org/a.mp3"
    );
  });
});
