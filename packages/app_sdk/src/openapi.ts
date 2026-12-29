import * as contracts from "@mbc/api-contracts";
import { ZodType, type ZodTypeAny } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

import { sdkErrors, sdkGenericErrorCodes } from "./errors.js";
import { sdkOperations } from "./index.js";
import type { SdkOperation } from "./operation.js";

export type JsonSchema = {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  const?: unknown;
  anyOf?: JsonSchema[];
  allOf?: JsonSchema[];
  additionalProperties?: boolean | JsonSchema;
  [keyword: string]: unknown;
};

const prefix = "#/components/schemas/";

/** "memberProfileSchema" is the component "MemberProfile". */
const named = Object.fromEntries(
  Object.entries(contracts)
    .filter((entry): entry is [string, ZodTypeAny] => entry[1] instanceof ZodType)
    .map(([name, schema]) => [
      name[0]!.toUpperCase() + name.slice(1).replace(/Schema$/, ""),
      schema
    ])
);

/** The shape as JSON Schema; the contracts' own schemas are referenced. */
function jsonSchema(schema: ZodTypeAny): {
  schema: JsonSchema;
  components: Record<string, JsonSchema>;
} {
  const { $schema: _, components, ...result } = zodToJsonSchema(schema, {
    basePath: ["#"],
    definitionPath: "components",
    definitions: named,
    target: "jsonSchema7",
    // A client leaves alone what it does not know: a newer backend may
    // answer more than this says.
    removeAdditionalStrategy: "strict",
    postProcess: (json, definition) =>
      json && trimsBeforeMax(definition) ? { ...json, "x-trim": true } : json
  }) as JsonSchema & { components: Record<string, JsonSchema> };
  return moved({ schema: result, components });
}

/** Whether a text is counted without the blanks around it, as the App does. */
function trimsBeforeMax(definition: unknown) {
  const { typeName, checks = [] } = definition as {
    typeName?: string;
    checks?: Array<{ kind: string }>;
  };
  const at = (kind: string) => checks.findIndex((check) => check.kind === kind);
  return typeName === "ZodString" && at("trim") >= 0 && at("max") > at("trim");
}

/** The references where OpenAPI keeps its schemas. */
function moved<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value).replaceAll('"#/components/', `"${prefix}`)
  ) as T;
}

/** The SDK as an OpenAPI 3.1 document. */
export function openApiDocument(version: string) {
  let components: Record<string, JsonSchema> = {};
  const convert = (schema: ZodTypeAny) => {
    const converted = jsonSchema(schema);
    components = converted.components;
    return withoutPartReferences(converted.schema, components);
  };
  const paths: Record<string, Record<string, unknown>> = {};
  for (const operation of sdkOperations) {
    const [method, path] = operation.route.split(" ") as [string, string];
    const openPath = path.replace(/:(\w+)/g, "{$1}");
    (paths[openPath] ??= {})[method.toLowerCase()] = describe(
      operation,
      path,
      convert,
      (query) => parametersOf(operation.route, convert(query), components)
    );
  }
  const used = reachable(paths, (name) => {
    const schema = components[name];
    return schema && withoutPartReferences(schema, components);
  });
  return {
    openapi: "3.1.0",
    info: {
      title: "MBC WalkWith App SDK",
      version,
      description:
        "Every request the App and the public website may send. Written by packages/app_sdk; do not edit."
    },
    servers: [{ url: "https://{host}", variables: { host: { default: "example.com" } } }],
    paths,
    components: {
      securitySchemes: { member: { type: "http", scheme: "bearer" } },
      schemas: Object.fromEntries(
        Object.entries(used).sort(([a], [b]) => (a < b ? -1 : 1))
      )
    },
    "x-errors": sdkErrors,
    "x-generic-error-codes": sdkGenericErrorCodes
  };
}

function describe(
  operation: SdkOperation,
  path: string,
  convert: (schema: ZodTypeAny) => JsonSchema,
  queryParameters: (query: ZodTypeAny) => unknown[]
) {
  const { access, body, file, guestIdentity, localized, notes, query, response } =
    operation;
  const header = (name: string) => ({ name, in: "header", schema: { type: "string" } });
  return {
    operationId: operationId(operation.route),
    tags: [operation.group],
    summary: operation.summary,
    ...(notes ? { description: notes } : {}),
    ...(access === "public"
      ? {}
      : { security: [{ member: [] }, ...(access === "optional_member" ? [{}] : [])] }),
    parameters: [
      ...[...path.matchAll(/:(\w+)/g)].map(([, name]) => ({
        name,
        in: "path",
        required: true,
        schema: { type: "string" }
      })),
      ...(query ? queryParameters(query) : []),
      ...(localized ? [header("accept-language")] : []),
      ...(guestIdentity ? [header("x-external-user-id")] : [])
    ],
    ...(body
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: convert(body) } }
          }
        }
      : {}),
    responses: {
      "200": {
        description: operation.summary,
        content: response
          ? {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: convert(response),
                    meta: { type: "object" }
                  },
                  required: ["data", "meta"]
                }
              }
            }
          : { [file!]: { schema: { type: "string", format: "binary" } } }
      },
      default: {
        description: "The request was refused or failed.",
        content: {
          "application/json": { schema: { $ref: `${prefix}ApiError` } }
        }
      }
    }
  };
}

/** The query's fields, each a parameter; a contract's own query is a reference. */
function parametersOf(
  route: string,
  query: JsonSchema,
  components: Record<string, JsonSchema>
) {
  const { properties, required } = query.$ref
    ? withoutPartReferences(components[query.$ref.slice(prefix.length)]!, components)
    : query;
  if (!properties) throw new Error(`The SDK cannot name the query of ${route}.`);
  return Object.entries(properties).map(([name, schema]) => ({
    name,
    in: "query",
    required: required?.includes(name) ?? false,
    schema
  }));
}

/** "GET /v1/me/groups/:groupId" is "getMeGroupsByGroupId". */
export function operationId(route: string) {
  const [method, path] = route.split(" ") as [string, string];
  const words = path
    .replace("/v1/", "")
    .split(/[/-]/)
    .map((word) => (word.startsWith(":") ? `by-${word.slice(1)}` : word))
    .join("-")
    .split("-");
  return (
    method.toLowerCase() +
    words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join("")
  );
}

/**
 * A field two schemas share is written as a reference into whichever comes
 * first, often one only the admin Web uses. It is written out here instead,
 * so only whole schemas are referred to.
 */
function withoutPartReferences<T>(
  value: T,
  components: Record<string, JsonSchema>
): T {
  if (Array.isArray(value)) {
    return value.map((item) => withoutPartReferences(item, components)) as T;
  }
  if (typeof value !== "object" || value === null) return value;
  const reference = (value as JsonSchema).$ref;
  const [name, ...steps] = reference?.slice(prefix.length).split("/") ?? [];
  if (reference && steps.length > 0) {
    let part: unknown = components[name!];
    for (const step of steps) part = (part as Record<string, unknown>)[step];
    return withoutPartReferences(part, components) as T;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      withoutPartReferences(item, components)
    ])
  ) as T;
}

/** The named schemas something refers to, through others too. */
function reachable(
  from: unknown,
  find: (name: string) => JsonSchema | undefined
) {
  const found: Record<string, JsonSchema> = {};
  const visit = (value: unknown) => {
    for (const [, name] of JSON.stringify(value).matchAll(
      /"#\/components\/schemas\/(\w+)/g
    )) {
      if (found[name!]) continue;
      const schema = find(name!);
      if (!schema) throw new Error(`The SDK has no schema ${name}.`);
      found[name!] = schema;
      visit(schema);
    }
  };
  visit(from);
  return found;
}
