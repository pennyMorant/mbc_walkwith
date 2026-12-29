import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { Client } from "pg";

import { loadConfig } from "./config/env.js";
import { checkStartup } from "./config/startup_check.js";
import { AndroidAppService } from "./modules/app-releases/android_app.service.js";
import { publicBucketStore } from "./modules/app-releases/public_file_store.js";
import { importBibleKnowledge } from "./modules/bible-knowledge/import_bible_knowledge.js";
import { PostgresAuditRepository } from "./modules/audit/postgres-audit.repository.js";
import { checkStorage } from "./modules/media/storage_check.js";
import { deleteMemberAccount } from "./modules/members/auth/postgres_member_account_deletion.js";
import { PostgresSettingsRepository } from "./modules/settings/postgres-settings.repository.js";
import { serve } from "./serve.js";
import { createManagedDb } from "./shared/db/client.js";

/**
 * The entry of the released program, one executable with the commands the
 * server scripts call. Its migrations and data lie beside it. Development
 * runs `main.ts` and Drizzle Kit instead.
 */

// Set by `bun build --define` in tools/scripts/release/build_release.sh.
declare const MBC_WALKWITH_VERSION: string | undefined;

const releaseDir = dirname(process.execPath);

const commands: Record<string, () => Promise<void> | void> = {
  version: () => {
    console.log(
      typeof MBC_WALKWITH_VERSION === "string" ? MBC_WALKWITH_VERSION : "dev"
    );
  },
  "check-config": async () => {
    await checkStartup();
    console.log("configuration ok");
  },
  "check-storage": () => checkStorage(loadConfig()),
  migrate: runMigrations,
  "delete-members": () => deleteMembersAgain(process.argv.slice(3)),
  "import-bible-knowledge": () =>
    importBibleKnowledge(join(releaseDir, "data", "bible_knowledge")),
  "publish-app": () => publishApp(process.argv[3]),
  serve
};

/** Runs the migrations not yet in the database, all in one transaction. */
async function runMigrations() {
  const { databaseUrl } = loadConfig();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to migrate.");
  }
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await migrate(drizzle(client), {
      migrationsFolder: join(releaseDir, "migrations")
    });
    console.log("migrations complete");
  } finally {
    await client.end();
  }
}

/**
 * After a restore: members who had deleted their account since the backup was
 * made are in it again. Ids it does not have are passed over.
 */
async function deleteMembersAgain(memberIds: string[]) {
  const { databaseUrl } = loadConfig();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to delete members.");
  }
  const { db, close } = createManagedDb(databaseUrl);
  let deleted = 0;
  try {
    for (const memberId of memberIds) {
      await db.transaction(async (transaction) => {
        if (!(await deleteMemberAccount(transaction, memberId))) return;
        await new PostgresAuditRepository(transaction).record({
          actorUserId: null,
          action: "member.account.delete",
          resourceType: "member",
          resourceId: memberId,
          afterJson: { requestedOn: "restore" }
        });
        deleted += 1;
      });
    }
  } finally {
    await close();
  }
  console.log(`deleted again: ${deleted}`);
}

/** A new Android test version for the public site. */
async function publishApp(path: string | undefined) {
  const config = loadConfig();
  if (!config.databaseUrl || !path) {
    throw new Error("Usage: DATABASE_URL=... publish-app FILE");
  }
  const { db, close } = createManagedDb(config.databaseUrl);
  try {
    const service = new AndroidAppService(
      new PostgresSettingsRepository(db),
      () => publicBucketStore(config)
    );
    const { version, url } = await service.publish(
      { name: basename(path), content: await readFile(path) },
      null
    );
    console.log(`The site offers ${version}: ${url}`);
  } finally {
    await close();
  }
}

const command = commands[process.argv[2] ?? ""];
if (!command) {
  console.error(`Usage: mbc_walkwith {${Object.keys(commands).join("|")}}`);
  process.exit(2);
}
try {
  await command();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
