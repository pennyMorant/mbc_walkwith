import { expect, it } from "vitest";

import { buildTestApp, login } from "./route_test_harness.js";

// Over a real connection, as a browser sends it: `inject` leaves out what a
// client adds on its own.
it("takes a request that names JSON and has no body", async () => {
  const harness = await buildTestApp();
  const { accessToken } = await login(harness.app);
  const address = await harness.app.listen({ port: 0, host: "127.0.0.1" });
  const send = (method: string, path: string, body?: string) =>
    fetch(`${address}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json"
      },
      ...(body === undefined ? {} : { body })
    });

  expect((await send("DELETE", "/v1/admin/android-test-app")).status).toBe(200);
  expect((await send("DELETE", "/v1/admin/sermons/none")).status).toBe(404);

  // What is there is still read, and checked.
  for (const body of ["", "{", '{"__proto__":{"a":1}}']) {
    const answer = await send("PATCH", "/v1/admin/settings/church.name", body);
    expect(answer.status, body).toBe(400);
  }
  const saved = await send(
    "PATCH",
    "/v1/admin/settings/church.name",
    '{"value":"Example Church"}'
  );
  expect(saved.status).toBe(200);
  await harness.close();
});
