import { drizzle } from "drizzle-orm/node-postgres";
import { DatabaseError, Pool, type PoolClient, type PoolConfig } from "pg";

import type { AppConfig } from "../../config/env.js";
import { isAppError } from "../http/app-error.js";
import { schema } from "./schema/index.js";

/** What is logged about a lost connection: never its host, user or URL. */
export type DbConnectionErrorLog = {
  code: string | null;
  message: string;
};

export type DbPoolOptions = {
  maxConnections?: number;
  connectionTimeoutMs?: number;
  statementTimeoutMs?: number;
  idleInTransactionTimeoutMs?: number;
  onConnectionError?: (error: DbConnectionErrorLog) => void;
};

// The client gives up this long after the server should have cancelled the
// statement: only a server that no longer answers gets that far.
const queryTimeoutGraceMs = 5_000;

/** The API's pool: size and timeouts from config, errors to its logger. */
export function createManagedDbFromConfig(
  config: AppConfig,
  onConnectionError: (error: DbConnectionErrorLog) => void
) {
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is required for Postgres mode.");
  }

  return createManagedDb(config.databaseUrl, {
    maxConnections: config.dbPoolMax,
    connectionTimeoutMs: config.dbConnectionTimeoutMs,
    statementTimeoutMs: config.dbStatementTimeoutMs,
    idleInTransactionTimeoutMs: config.dbIdleInTransactionTimeoutMs,
    onConnectionError
  });
}

/**
 * A database client on its own connection pool. Without options it has pg's
 * defaults and no timeouts, for scripts whose imports may run long.
 */
export function createManagedDb(
  connectionString: string,
  options: DbPoolOptions = {}
) {
  const pool = createPool(connectionString, options);
  return {
    db: createPooledDb(pool),
    close: () => pool.end()
  };
}

export function createDbFromConnectionString(connectionString: string) {
  return createManagedDb(connectionString).db;
}

function createPool(connectionString: string, options: DbPoolOptions) {
  const pool = new Pool({
    connectionString,
    keepAlive: true,
    ...definedOnly({
      max: options.maxConnections,
      connectionTimeoutMillis: options.connectionTimeoutMs,
      statement_timeout: options.statementTimeoutMs,
      query_timeout:
        options.statementTimeoutMs === undefined
          ? undefined
          : options.statementTimeoutMs + queryTimeoutGraceMs,
      idle_in_transaction_session_timeout: options.idleInTransactionTimeoutMs
    })
  });
  const report = options.onConnectionError ?? reportToStderr;
  // A lost connection makes its client emit "error", and an "error" event
  // nobody listens to ends the process. pg listens only while the client is
  // idle, and passes that on as the pool's own "error"; during a transaction
  // nobody does. This listener stays on the client, so it reports both, once
  // per connection. The pool drops the client and connects a new one for the
  // next query; the interrupted query rejects to its caller.
  pool.on("connect", (client) => {
    let reported = false;
    client.on("error", (error) => {
      if (!reported) {
        reported = true;
        report(connectionErrorLog(error));
      }
    });
  });
  pool.on("error", () => undefined);
  return pool;
}

/**
 * Drizzle over the pool, with transactions on a connection this module
 * checks out itself. Drizzle's own checkout never returns a connection whose
 * `begin` fails, and returns one whose rollback failed as if it were usable;
 * a few lost connections would use up the pool.
 */
function createPooledDb(pool: Pool) {
  const db = drizzle(pool, { schema });
  const clientDbs = new WeakMap<PoolClient, ReturnType<typeof clientDb>>();
  db.transaction = async (change, config) => {
    const client = await pool.connect();
    let discard = false;
    try {
      const connection = clientDbs.get(client) ?? clientDb(client);
      clientDbs.set(client, connection);
      return await connection.transaction(change, config);
    } catch (error) {
      // A failed begin or rollback rejects with its own error. A refusal of
      // ours or of Postgres came from the change, after a clean rollback.
      discard = !isAppError(error) && !(error instanceof DatabaseError);
      throw error;
    } finally {
      client.release(discard);
    }
  };
  return db;
}

function clientDb(client: PoolClient) {
  return drizzle(client, { schema });
}

function connectionErrorLog(error: Error & { code?: unknown }) {
  return {
    code: typeof error.code === "string" ? error.code : null,
    message: error.message
  };
}

function reportToStderr(error: DbConnectionErrorLog) {
  console.error("database connection lost", error);
}

function definedOnly(config: PoolConfig): PoolConfig {
  return Object.fromEntries(
    Object.entries(config).filter(([, value]) => value !== undefined)
  );
}

export type AppDb = ReturnType<typeof createDbFromConnectionString>;
export type AppTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];
export type AppDbOrTransaction = AppDb | AppTransaction;
