import { expect, test } from "bun:test";

import { fittedSize, prepareImage } from "../src/core/media/prepare_image";

test("a picture is made smaller in its own shape, never larger", () => {
  expect(fittedSize(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
  expect(fittedSize(3024, 4032, 2048)).toEqual({ width: 1536, height: 2048 });
  expect(fittedSize(600, 400, 640)).toEqual({ width: 600, height: 400 });
  expect(fittedSize(9000, 1, 640)).toEqual({ width: 640, height: 1 });
});

test("a GIF is sent as it is, without a small copy", async () => {
  const file = new File(["GIF89a"], "moving.gif", { type: "image/gif" });
  expect(await prepareImage(file)).toEqual({ file, previewBytes: 0 });
});
