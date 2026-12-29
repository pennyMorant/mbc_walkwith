import { createPrivateKey } from "node:crypto";
import { Client } from "pg";

import { loadConfig } from "./env.js";

/**
 * What the program needs to start and work, tried before a server stops the
 * running one: the settings, the Google keys in them and the database.
 */
export async function checkStartup() {
  const config = loadConfig();
  assertServiceAccount("FCM_SERVICE_ACCOUNT_JSON", config.fcmServiceAccountJson);
  assertServiceAccount(
    "FIREBASE_SERVICE_ACCOUNT_JSON",
    config.firebaseServiceAccountJson
  );
  if (!config.databaseUrl) return;
  const client = new Client({
    connectionString: config.databaseUrl,
    connectionTimeoutMillis: 5_000
  });
  try {
    await client.connect();
    await client.query("select 1");
  } catch (error) {
    throw new Error(
      `The database in DATABASE_URL does not answer: ${error instanceof Error ? error.message : "unknown reason"}`
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

/**
 * A key that lost its backslashes to an unquoted settings line is still
 * JSON, and fails only when the first push is signed. Messages never repeat
 * the value.
 */
export function assertServiceAccount(name: string, json: string | undefined) {
  if (!json?.trim()) return;
  try {
    const account = JSON.parse(json) as Record<string, unknown>;
    if (!account.project_id || !account.client_email) throw new Error();
    createPrivateKey(String(account.private_key));
  } catch {
    throw new Error(
      `${name} is no service account with a readable key. Put its JSON on one line between single quotes.`
    );
  }
}
