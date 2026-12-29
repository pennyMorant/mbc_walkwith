import { createServer, type Server, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import {
  createManagedDb,
  type DbConnectionErrorLog
} from "../src/shared/db/client.js";

/**
 * A lost connection emits "error" on its pg client. Unhandled, the event
 * ends the API process; under Vitest it fails the run. A fake Postgres
 * server drops connections on demand here.
 */
describe("a lost database connection", () => {
  const cleanups: (() => Promise<unknown>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  async function connect(
    options: { onQuery?: (text: string, socket: Socket) => boolean } = {}
  ) {
    const server = await FakePostgres.start(options.onQuery);
    cleanups.push(() => server.stop());
    const errors: DbConnectionErrorLog[] = [];
    const managed = createManagedDb(
      `postgres://synthetic-user:synthetic-password@127.0.0.1:${server.port}/synthetic`,
      {
        maxConnections: 1,
        connectionTimeoutMs: 1_000,
        onConnectionError: (error) => errors.push(error)
      }
    );
    cleanups.push(() => managed.close());
    return { server, db: managed.db, errors };
  }

  it("is logged without connection details and replaced while idle", async () => {
    const { server, db, errors } = await connect();
    await db.execute(sql`select 1`);

    server.dropConnections();
    await expect.poll(() => errors.length).toBe(1);
    expect(errors).toEqual([
      { code: null, message: "Connection terminated unexpectedly" }
    ]);
    expect(JSON.stringify(errors)).not.toContain("synthetic");

    await db.execute(sql`select 1`);
    expect(server.connections).toBe(2);
  });

  it("fails only its own transaction and is replaced", async () => {
    const { server, db, errors } = await connect();

    await expect(
      db.transaction(async (transaction) => {
        await transaction.execute(sql`select 1`);
        server.dropConnections();
        await expect.poll(() => errors.length).toBe(1);
        await transaction.execute(sql`select 2`);
      })
    ).rejects.toThrow();

    await db.transaction((transaction) => transaction.execute(sql`select 3`));
    expect(errors).toHaveLength(1);
    expect(server.connections).toBe(2);
  });

  // Drizzle's own checkout kept such a connection forever: with one
  // connection in the pool, nothing could connect again.
  it("does not use up the pool when it drops on begin", async () => {
    let drops = 2;
    const { server, db } = await connect({
      onQuery: (text, socket) => {
        if (text.startsWith("begin") && drops > 0) {
          drops -= 1;
          socket.destroy();
          return true;
        }
        return false;
      }
    });
    const change = () =>
      db.transaction((transaction) => transaction.execute(sql`select 1`));

    await expect(change()).rejects.toThrow("Connection terminated");
    await expect(change()).rejects.toThrow("Connection terminated");
    await change();
    expect(server.connections).toBe(3);
  });
});

function message(type: string, body: Buffer) {
  const length = Buffer.alloc(4);
  length.writeInt32BE(body.length + 4);
  return Buffer.concat([Buffer.from(type), length, body]);
}

const ready = message("Z", Buffer.from("I"));
const authenticated = message("R", Buffer.from([0, 0, 0, 0]));
const completed = message("C", Buffer.from("SELECT 0\0"));

// Accepts any login and answers every query with no rows.
class FakePostgres {
  connections = 0;
  private readonly sockets = new Set<Socket>();

  private constructor(
    private readonly server: Server,
    private readonly onQuery: (text: string, socket: Socket) => boolean
  ) {
    server.on("connection", (socket) => this.serve(socket));
  }

  static async start(
    onQuery: (text: string, socket: Socket) => boolean = () => false
  ) {
    const server = createServer();
    const fake = new FakePostgres(server, onQuery);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    return fake;
  }

  get port() {
    return (this.server.address() as AddressInfo).port;
  }

  dropConnections() {
    for (const socket of this.sockets) {
      socket.destroy();
    }
  }

  async stop() {
    this.dropConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  private serve(socket: Socket) {
    this.connections += 1;
    this.sockets.add(socket);
    socket.on("close", () => this.sockets.delete(socket));
    socket.on("error", () => undefined);
    let started = false;
    socket.on("data", (data) => {
      if (!started) {
        started = true;
        socket.write(Buffer.concat([authenticated, ready]));
        return;
      }
      const kind = String.fromCharCode(data[0]!);
      if (kind === "X") {
        socket.end();
        return;
      }
      // Query: type, length, text. Parse: type, length, empty name, text.
      const text = data.subarray(kind === "P" ? 6 : 5).toString();
      if (this.onQuery(text, socket)) {
        return;
      }
      socket.write(
        Buffer.concat(
          kind === "Q"
            ? [completed, ready]
            : [
                message("1", Buffer.alloc(0)),
                message("2", Buffer.alloc(0)),
                message("n", Buffer.alloc(0)),
                completed,
                ready
              ]
        )
      );
    });
  }
}
