import { describe, expect, test } from "bun:test";

import { apiRouteContractRegistry } from "@mbc/api-contracts";
import { ZodEffects, type ZodObject, type ZodRawShape, type ZodTypeAny } from "zod";

import {
  isSdkError,
  routesOutsideSdk,
  sdkErrors,
  sdkOperationFor,
  sdkOperations
} from "../src/index.js";
import { openApiDocument, operationId } from "../src/openapi.js";

const document = openApiDocument("test");

describe("the App SDK", () => {
  test("has every request a client may send, and no others", () => {
    const clientRoutes = apiRouteContractRegistry
      .flatMap((entry) => [...entry.routes] as string[])
      .filter((route) => !route.includes("/v1/admin/"));
    expect([...sdkOperations.map(({ route }) => route), ...routesOutsideSdk].sort()).toEqual(
      clientRoutes.sort()
    );
  });

  test("names each request and error once", () => {
    const names = sdkOperations.map(({ route }) => operationId(route));
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(sdkErrors.map(({ code, status }) => `${status} ${code}`)).size).toBe(sdkErrors.length);
  });

  test("names every parameter of a request's query", () => {
    for (const { query, route } of sdkOperations) {
      if (!query) continue;
      let shape: ZodTypeAny = query;
      while (shape instanceof ZodEffects) shape = shape.innerType();
      const [method, path] = route.split(" ") as [string, string];
      const { parameters } = document.paths[path.replace(/:(\w+)/g, "{$1}")]![
        method.toLowerCase()
      ] as { parameters: Array<{ name: string; in: string }> };
      expect(
        parameters.filter((item) => item.in === "query").map(({ name }) => name)
      ).toEqual(Object.keys((shape as ZodObject<ZodRawShape>).shape));
    }
  });

  test("refers only to schemas it has, none of them the admin's", () => {
    const names = Object.keys(document.components.schemas);
    for (const [, name] of JSON.stringify(document).matchAll(/"\$ref":"#\/components\/schemas\/([^"]+)"/g)) {
      expect(names).toContain(name!);
    }
    expect(names.filter((name) => name.includes("Admin"))).toEqual([]);
  });

  test("finds a request by its path, the exact one first", () => {
    expect(sdkOperationFor("GET", "/v1/sermons/facets")?.route).toBe("GET /v1/sermons/facets");
    expect(sdkOperationFor("get", "/v1/sermons/abc")?.route).toBe("GET /v1/sermons/:sermonId");
    expect(sdkOperationFor("GET", "/v1/admin/members")).toBeUndefined();
  });

  test("knows a refusal by its code and status", () => {
    expect(isSdkError("event_capacity_full", 409)).toBe(true);
    expect(isSdkError("event_capacity_full", 400)).toBe(false);
    expect(isSdkError("internal_error", 500)).toBe(true);
  });

  test("keeps the limits a form is checked against", () => {
    const { MemberSelfUpdateRequest } = document.components.schemas;
    expect(JSON.stringify(MemberSelfUpdateRequest!.properties!.phone)).toContain('"maxLength":40');
  });
});
