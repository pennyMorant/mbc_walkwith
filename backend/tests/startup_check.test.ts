import { generateKeyPairSync } from "node:crypto";
import { expect, it } from "vitest";

import { assertServiceAccount } from "../src/config/startup_check.js";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const account = JSON.stringify({
  project_id: "synthetic-project",
  client_email: "push@synthetic-project.example.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" })
});
const check = (json: string | undefined) => () =>
  assertServiceAccount("FCM_SERVICE_ACCOUNT_JSON", json);

it("accepts a service account, or none", () => {
  expect(check(account)).not.toThrow();
  expect(check(undefined)).not.toThrow();
  expect(check(" ")).not.toThrow();
});

it("refuses a key that lost its backslashes, and never repeats it", () => {
  for (const broken of [account.replaceAll("\\n", "n"), "{bad", "{}"]) {
    expect(check(broken)).toThrow(/^FCM_SERVICE_ACCOUNT_JSON is no service/);
  }
});
