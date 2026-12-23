import { execFile } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Runs Drizzle migrations once before any test file starts. Postgres
 * integration files run in parallel; letting each migrate a fresh database
 * concurrently races on extension and table creation.
 */
export default async function setup() {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) {
    return;
  }
  await execFileAsync("bun", ["run", "db:migrate"], {
    cwd: backendRoot,
    env: { ...process.env, DATABASE_URL: testDatabaseUrl }
  });
}
