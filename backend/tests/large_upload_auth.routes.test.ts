import { connect } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";

import { buildTestApp } from "./route_test_harness.js";

let harness: Awaited<ReturnType<typeof buildTestApp>>;
let port: number;

beforeAll(async () => {
  harness = await buildTestApp();
  port = Number(
    new URL(await harness.app.listen({ port: 0, host: "127.0.0.1" })).port
  );
});
afterAll(() => harness.close());

/** Announces a large body, sends none of it, and returns the answer's status. */
function announce(path: string, type: string) {
  return new Promise<string>((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () =>
      socket.write(
        `POST ${path} HTTP/1.1\r\nhost: localhost\r\ncontent-type: ${type}\r\ncontent-length: 5000000\r\n\r\n`
      )
    );
    socket.setTimeout(3000, () => {
      socket.destroy();
      reject(new Error(`${path} waits for the body of a stranger`));
    });
    socket.once("data", (data) => {
      socket.destroy();
      resolve(data.toString().split(" ")[1]!);
    });
    socket.once("error", reject);
  });
}

// Read first, a few such bodies fill the server's memory.
it.each([
  ["/v1/admin/android-test-app", "application/octet-stream"],
  ["/v1/admin/android-test-app", "application/json"],
  ["/v1/admin/sermons/any/audio", "audio/mp4"],
  ["/v1/admin/media/images", "image/png"],
  ["/v1/admin/life-posts/images", "image/png"],
  ["/v1/admin/directory/households/any/photo", "image/png"],
  ["/v1/admin/directory/import", "application/json"]
])("answers a stranger's upload to %s (%s) before reading it", async (path, type) => {
  expect(await announce(path, type)).toBe("401");
});
