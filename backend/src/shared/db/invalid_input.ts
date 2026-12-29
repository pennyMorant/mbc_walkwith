import type { FastifyRequest } from "fastify";
import type { DatabaseError } from "pg";

// PostgreSQL's codes for a value no column of the type can hold: text that is
// no uuid or no JSON, a number beyond the column, a NUL character in text and
// in JSON, a time that is none or beyond its calendar.
const invalidInputCodes = new Set([
  "22P02",
  "22003",
  "22021",
  "22P05",
  "22007",
  "22008"
]);
const invalidTimeCodes = new Set(["22007", "22008"]);

/** Whether the database refused a value for what it is. */
export function isInvalidDatabaseInput(error: unknown): error is Error {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    invalidInputCodes.has(error.code)
  );
}

/**
 * Whether the value the database refused came with the request: an id typed
 * by hand, a number too large to store, a character JSON or text cannot
 * hold, a time in the year 0. A refused value the request does not hold was built by the server,
 * and is the server's fault.
 */
export function isRequestInputRefused(
  error: unknown,
  request: Pick<FastifyRequest, "params" | "query" | "headers" | "body">
): boolean {
  if (!isInvalidDatabaseInput(error)) {
    return false;
  }
  const refused = /"([^]*)"/.exec(error.message)?.[1]?.toLowerCase();
  const refusable = invalidTimeCodes.has((error as DatabaseError).code ?? "")
    ? holdsTimeBeforeYearOne
    : (value: string | number) => isRefusable(value, refused);
  return [request.params, request.query, request.headers, request.body].some(
    (part) => someValue(part, refusable)
  );
}

/**
 * Whether the text, alone or in a list cursor, names a time Postgres has no
 * year for. The schemas let only real ISO times through, and of those it
 * refuses only the ones before the year 1. The server rewrites a time before
 * it stores it, so the refused text itself need not be in the request.
 */
function holdsTimeBeforeYearOne(value: string | number) {
  const times = String(value).match(/\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-][\d:]+)?)?/g);
  return (times ?? []).some((time) => new Date(time).getUTCFullYear() < 1);
}

function isRefusable(value: string | number, refused: string | undefined) {
  if (typeof value === "string" && /\0|\p{Surrogate}/u.test(value)) {
    return true;
  }
  if (refused === undefined) {
    return false;
  }
  const text = String(value).trim().toLowerCase();
  // A number may be written another way than it was sent ("1e+21").
  return text === refused || (text !== "" && Number(text) === Number(refused));
}

/** Whether test holds for a text or number in value, or for an object key. */
function someValue(
  value: unknown,
  test: (value: string | number) => boolean
): boolean {
  if (typeof value === "string" || typeof value === "number") {
    return test(value);
  }
  if (value === null || typeof value !== "object" || Buffer.isBuffer(value)) {
    return false;
  }
  return Object.entries(value).some(
    ([key, item]) => test(key) || someValue(item, test)
  );
}

/** Whether lookup finds a record; an id no record can have finds none. */
export async function recordExists(
  lookup: Promise<unknown | null>
): Promise<boolean> {
  try {
    return (await lookup) !== null;
  } catch (error) {
    if (isInvalidDatabaseInput(error)) {
      return false;
    }
    throw error;
  }
}
