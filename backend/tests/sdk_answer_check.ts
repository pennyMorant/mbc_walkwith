import { isSdkError, sdkOperationFor } from "@mbc/app-sdk";
import type { buildApp } from "../src/app.js";

type App = Awaited<ReturnType<typeof buildApp>>;

/**
 * Holds every request a route test sends against the App SDK
 * (`packages/app_sdk`): a successful answer must have the documented shape
 * and no field besides, what the test sent must be a documented request, and a
 * refusal must have a documented code. So the SDK's reference is checked by the whole backend test suite.
 * Returns what did not agree.
 */
export function holdAgainstSdk(app: App): ReadonlySet<string> {
  const problems = new Set<string>();
  app.addHook("onSend", async (request, reply, payload) => {
    const path = request.url.split("?")[0]!;
    const operation = sdkOperationFor(request.method, path);
    if (!operation) return payload;
    const report = (what: string) => problems.add(`${operation.route}: ${what}`);
    if (reply.statusCode >= 400 && typeof payload === "string") {
      const { error } = JSON.parse(payload) as { error: { code: string } };
      if (!isSdkError(error.code, reply.statusCode)) {
        report(`refuses with ${reply.statusCode} ${error.code}, which is not documented`);
      }
    }
    if (reply.statusCode >= 300) return payload;
    for (const [part, schema, value] of [
      ["query", operation.query, request.query],
      ["body", operation.body, request.body ?? {}]
    ] as const) {
      const checked = schema?.safeParse(value);
      if (checked && !checked.success) {
        report(`${part} not documented: ${checked.error.message}`);
        continue;
      }
      // A body may carry what the backend ignores; a query names its choices.
      if (part === "body") continue;
      for (const field of fieldsLeftOut(value, checked ? checked.data : {})) {
        report(`takes query "${field}", which is not documented`);
      }
    }
    if (!operation.response || typeof payload !== "string") return payload;
    const { data } = JSON.parse(payload) as { data: unknown };
    const answer = operation.response.safeParse(data);
    if (!answer.success) {
      report(`answer not documented: ${answer.error.message}`);
    } else {
      for (const field of fieldsLeftOut(data, answer.data)) {
        report(`answers "${field}", which is not documented`);
      }
    }
    return payload;
  });
  return problems;
}

/** The fields of `sent` that its schema did not know, by path. */
function fieldsLeftOut(sent: unknown, known: unknown, at = ""): string[] {
  if (Array.isArray(sent) && Array.isArray(known)) {
    return sent.flatMap((item, index) => fieldsLeftOut(item, known[index], `${at}[]`));
  }
  if (!isRecord(sent) || !isRecord(known)) return [];
  return Object.entries(sent).flatMap(([field, value]) =>
    field in known
      ? fieldsLeftOut(value, known[field], `${at}.${field}`)
      : [`${at}.${field}`]
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
