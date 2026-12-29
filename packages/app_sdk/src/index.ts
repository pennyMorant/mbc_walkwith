import { accountOperations } from "./account_operations.js";
import { churchOperations } from "./church_operations.js";
import { contentOperations } from "./content_operations.js";
import type { SdkOperation } from "./operation.js";

export {
  isSdkError,
  sdkErrors,
  sdkGenericErrorCodes,
  type SdkError
} from "./errors.js";
export type { SdkAccess, SdkOperation } from "./operation.js";

/** Every request the App and the public website may send. */
export const sdkOperations: SdkOperation[] = [
  ...accountOperations,
  ...churchOperations,
  ...contentOperations
];

/**
 * Client routes that are no part of the SDK: a payment provider calls the
 * first; nginx serves the others to search engines and link previews.
 */
export const routesOutsideSdk = [
  "POST /v1/webhooks/giving/stripe",
  "GET /v1/public/events/:eventId/share-tags",
  "GET /v1/public/robots",
  "GET /v1/public/sitemap"
];

/** The operation a sent request is, by method and path. */
export function sdkOperationFor(method: string, path: string) {
  const matching = matchers.filter(
    (item) => item.method === method.toUpperCase() && item.pattern.test(path)
  );
  // "/v1/sermons/facets" is no sermon: the route without a parameter wins.
  return matching.sort((left, right) => left.parameters - right.parameters)[0]
    ?.operation;
}

const matchers = sdkOperations.map((operation) => {
  const [method, path] = operation.route.split(" ") as [string, string];
  return {
    operation,
    method,
    parameters: path.split(":").length,
    pattern: new RegExp(`^${path.replace(/:\w+/g, "[^/]+")}$`)
  };
});
