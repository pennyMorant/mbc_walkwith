import { auditLogListResponseSchema } from "@mbc/api-contracts";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import type { AppDb } from "../src/shared/db/client.js";
import {
  clientRequest,
  type ClientRequest
} from "../src/shared/idempotency/client_request.js";
import { expectResponseData } from "./contract_assertions.js";
import type { buildTestApp } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

/** A request of its own, for a repository create a test does once. */
export function newClientRequest(): ClientRequest {
  return clientRequest(randomUUID(), {});
}

/** The same as the columns of a row a test inserts itself. */
export function newClientRequestColumns() {
  const { id, requestHash } = newClientRequest();
  return { clientRequestId: id, clientRequestHash: requestHash };
}

/**
 * The audit rows of one action on one resource type, as the admin audit
 * log lists them: a keyed create's retry must not add one.
 */
export async function auditRowsFor(
  app: TestApp,
  accessToken: string,
  action: string,
  resourceType: string
) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?action=${action}&resourceType=${resourceType}&limit=100`,
    headers: { authorization: `Bearer ${accessToken}` }
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    `${action} audit`
  ).items;
}

/** The refusal of a client request id reused with another request. */
export function idempotencyConflict(evidence: Record<string, unknown>) {
  return {
    code: "idempotency_conflict",
    category: "state_conflict",
    retryable: false,
    nextAction: "refresh",
    evidence
  };
}

/**
 * Opens count pool connections first, so requests a Postgres test sends
 * together really overlap instead of each waiting for a connection to open.
 */
export async function openConnections(db: AppDb, count: number) {
  await Promise.all(
    Array.from({ length: count }, () => db.execute(sql`select pg_sleep(0.05)`))
  );
}
