import type { FastifyInstance } from "fastify";

import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { loggableError } from "./shared/db/database_error_log.js";

const shutdownTimeoutMs = 10_000;

/** Starts the API; on SIGINT or SIGTERM it finishes open requests first. */
export async function serve() {
  const config = loadConfig();
  const app = await buildApp(config);
  registerShutdownHandlers(app);

  try {
    await app.listen({ host: config.host, port: config.port });
    app.log.info(
      {
        host: config.host,
        port: config.port,
        publicApiBaseUrl: config.publicApiBaseUrl,
        dataMode: config.useMockData ? "mock" : "postgres",
        databaseConfigured: Boolean(config.databaseUrl)
      },
      "backend started"
    );
  } catch (error) {
    app.log.error({ err: loggableError(error) }, "backend failed to start");
    await app.close().catch(() => undefined);
    process.exit(1);
  }
}

function registerShutdownHandlers(app: FastifyInstance) {
  let shuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    app.log.info({ signal }, "shutdown signal received");

    const forceExitTimer = setTimeout(() => {
      app.log.error(
        { signal, timeoutMs: shutdownTimeoutMs },
        "graceful shutdown timed out; forcing exit"
      );
      process.exit(1);
    }, shutdownTimeoutMs);
    forceExitTimer.unref?.();

    try {
      await app.close();
      clearTimeout(forceExitTimer);
      app.log.info({ signal }, "backend stopped cleanly");
      process.exit(0);
    } catch (error) {
      clearTimeout(forceExitTimer);
      app.log.error(
        { err: loggableError(error), signal },
        "backend shutdown failed"
      );
      process.exit(1);
    }
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}
