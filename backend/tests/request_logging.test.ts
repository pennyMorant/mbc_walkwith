import { describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";
import { login, testConfig } from "./route_test_harness.js";

type LogLine = {
  level: number;
  msg: string;
  reqId?: string;
  req?: Record<string, unknown>;
  res?: { statusCode?: number };
};

async function buildLoggedApp() {
  const lines: string[] = [];
  const app = await buildApp(testConfig, {
    logStream: { write: (line: string) => void lines.push(line) }
  });
  return { app, lines };
}

function requestLines(lines: string[], requestId: string) {
  return lines
    .map((line) => JSON.parse(line) as LogLine)
    .filter((line) => line.reqId === requestId);
}

describe("request logging", () => {
  it("logs admin member and search requests without the query text", async () => {
    const { app, lines } = await buildLoggedApp();
    const { accessToken } = await login(app);

    const searches = [
      {
        requestId: "log-members-search",
        url: "/v1/admin/members?query=jane.doe%40example.com&limit=50",
        path: "/v1/admin/members"
      },
      {
        requestId: "log-admin-search",
        url: "/v1/admin/search?query=Jane%20Doe",
        path: "/v1/admin/search"
      }
    ];
    for (const search of searches) {
      const response = await app.inject({
        method: "GET",
        url: search.url,
        headers: {
          authorization: `Bearer ${accessToken}`,
          "x-request-id": search.requestId
        }
      });
      expect(response.statusCode).toBe(200);

      const logged = requestLines(lines, search.requestId);
      expect(logged.find((line) => line.msg === "incoming request")?.req).toEqual({
        method: "GET",
        url: search.path
      });
      expect(
        logged.find((line) => line.msg === "request completed")?.res
      ).toEqual({ statusCode: 200 });
    }

    const output = lines.join("");
    expect(output).not.toMatch(/jane/i);
    expect(output).not.toContain("query=");
    expect(output).not.toContain(accessToken);
    await app.close();
  });
});
