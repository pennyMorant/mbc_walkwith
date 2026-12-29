import { randomUUID } from "node:crypto";
import { auditLogListResponseSchema } from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { FcmPushProvider } from "../src/modules/notifications/fcm-push.provider.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type Request = {
  method: "GET" | "POST" | "PUT";
  url: string;
  payload?: object | Buffer;
  headers?: Record<string, string>;
};
type Send = (request: Request) => Promise<Awaited<ReturnType<TestApp["inject"]>>>;

const image = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

/**
 * A change and its audit row happen together. When the audit write fails the
 * request answers a retryable 500 and the state is as before; the retry makes
 * the change and audits it once.
 */
const changes: {
  action: string;
  prepare: (send: Send, app: TestApp) => Promise<Request>;
  state: (send: Send, change: Request) => Promise<unknown>;
}[] = [
  {
    action: "content_localization.update",
    prepare: async (send) => {
      const post = (await send(newPost)).json().data;
      return {
        method: "PUT",
        url: `/v1/admin/content-localizations/life_post/${post.id}/es`,
        payload: { sourceVersion: post.revision, fields: { title: "Hola" } }
      };
    },
    state: async (send, { url }) =>
      (await send({ method: "GET", url: url.replace(/\/es$/, "") })).json()
        .data.items
  },
  {
    action: "ai.provider.update",
    prepare: async () => ({
      method: "PUT",
      url: "/v1/admin/ai/providers/environment",
      payload: {
        label: "Synthetic provider",
        type: "openai_compatible",
        enabled: true,
        baseUrl: "https://relay.example.com/v1",
        defaultModel: "synthetic-model"
      }
    }),
    state: aiState
  },
  {
    action: "ai.policy.update",
    prepare: async (send) => ({
      method: "PUT",
      url: "/v1/admin/ai/policies/admin_drafts",
      payload: {
        ...(await aiState(send)).policies.find(
          (policy: { capability: string }) =>
            policy.capability === "admin_drafts"
        ),
        maxOutputTokens: 321
      }
    }),
    state: aiState
  },
  {
    action: "ai.budget.update",
    prepare: async (send) => ({
      method: "PUT",
      url: "/v1/admin/ai/budget",
      payload: { ...(await aiState(send)).budget, monthlyTokenLimit: 54_321 }
    }),
    state: aiState
  },
  {
    action: "life_post.upload_image",
    prepare: async () => ({
      method: "POST",
      url: `/v1/admin/life-posts/images?clientRequestId=${randomUUID()}`,
      headers: { "content-type": "image/png", "x-file-name": "synthetic.png" },
      payload: image
    }),
    state: async (send) =>
      (await send({ method: "GET", url: "/v1/admin/media" })).json().data.items
        .length
  },
  {
    action: "notification.delivery.cancel",
    prepare: async (send, app) => ({
      method: "POST",
      url: `/v1/admin/notifications/deliveries/${await retryingTask(send, app)}/cancel`
    }),
    state: deliveryStatuses
  }
];

describe("admin operation audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function withAdmin(run: (send: Send, app: TestApp) => Promise<void>) {
    const harness = await buildTestApp({
      aiProvider: "openai_compatible",
      aiApiKey: "synthetic-key",
      aiBaseUrl: "https://relay.example.com/v1",
      aiModel: "synthetic-model",
      fcmServiceAccountJson: JSON.stringify({
        project_id: "synthetic",
        client_email: "synthetic@example.com",
        private_key: "not-a-private-key"
      })
    });
    try {
      const { accessToken } = await login(harness.app);
      await run(
        ({ headers, ...request }) =>
          harness.app.inject({
            ...request,
            headers: { ...headers, authorization: `Bearer ${accessToken}` }
          }),
        harness.app
      );
    } finally {
      await harness.close();
    }
  }

  it.each(changes)("$action changes nothing without its audit row", (change) =>
    withAdmin(async (send, app) => {
      const request = await change.prepare(send, app);
      const before = await change.state(send, request);
      failNextAudit();
      const failed = await send(request);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error.retryable).toBe(true);
      expect(await change.state(send, request)).toEqual(before);
      expect(await auditCount(send, change.action)).toBe(0);

      expect((await send(request)).statusCode).toBe(200);
      expect(await change.state(send, request)).not.toEqual(before);
      expect(await auditCount(send, change.action)).toBe(1);
    })
  );

  it("does not push twice when an admin's retry could not be recorded", () =>
    withAdmin(async (send, app) => {
      const taskId = await retryingTask(send, app);
      const push = vi
        .spyOn(FcmPushProvider.prototype, "sendToDevices")
        .mockImplementation(async (targets) => ({
          attempted: targets.length,
          sent: targets.length,
          failed: 0,
          revokedTokens: 0
        }));
      const retry: Request = {
        method: "POST",
        url: `/v1/admin/notifications/deliveries/${taskId}/retry`
      };
      failNextAudit();
      expect((await send(retry)).statusCode).toBe(500);
      expect(await deliveryStatuses(send)).toEqual(["failed"]);
      expect(await auditCount(send, "notification.delivery.retry_one")).toBe(0);

      expect((await send(retry)).statusCode).toBe(200);
      expect(await deliveryStatuses(send)).toEqual(["sent"]);
      expect(await auditCount(send, "notification.delivery.retry_one")).toBe(1);
      expect(push.mock.calls.map(([targets]) => targets.length)).toEqual([
        1, 0
      ]);
    }));
});

const newPost: Request = {
  method: "POST",
  url: "/v1/admin/life-posts",
  payload: {
    clientRequestId: randomUUID(),
    type: "announcement",
    title: "Synthetic",
    body: "Synthetic body",
    visibility: "private"
  }
};

function failNextAudit() {
  vi.spyOn(InMemoryAuditRepository.prototype, "record").mockRejectedValueOnce(
    new Error("audit store unavailable")
  );
}

async function aiState(send: Send) {
  const { providers, policies, budget } = (
    await send({ method: "GET", url: "/v1/admin/ai/management" })
  ).json().data;
  return { providers, policies, budget };
}

async function deliveryStatuses(send: Send): Promise<string[]> {
  return (
    await send({ method: "GET", url: "/v1/admin/notifications/deliveries" })
  )
    .json()
    .data.items.map((task: { status: string }) => task.status);
}

// The unusable credential fails the push, which leaves the task retrying.
async function retryingTask(send: Send, app: TestApp): Promise<string> {
  const member = await loginMember(app, {
    email: "synthetic-push-member@example.com",
    displayName: "Synthetic Push Member"
  });
  await app.inject({
    method: "PUT",
    url: "/v1/member/devices/push-token",
    headers: { authorization: `Bearer ${member.accessToken}` },
    payload: {
      installationId: "synthetic-installation",
      platform: "ios",
      provider: "fcm",
      pushToken: "synthetic-token-abcdefghijklmnopqrstuvwxyz",
      permissionStatus: "authorized",
      locale: "en"
    }
  });
  const post = (await send(newPost)).json().data;
  await send({
    method: "POST",
    url: `/v1/admin/life-posts/${post.id}/publish`,
    headers: { "x-life-post-revision": String(post.revision) },
    payload: {
      visibility: "members",
      notifyApp: true,
      notification: { title: "Synthetic", body: "Synthetic body" }
    }
  });
  const [task] = (
    await send({ method: "GET", url: "/v1/admin/notifications/deliveries" })
  ).json().data.items;
  expect(task.status).toBe("retrying");
  return task.id;
}

async function auditCount(send: Send, action: string) {
  return expectResponseData(
    await send({
      method: "GET",
      url: `/v1/admin/audit-logs?action=${action}&limit=20`
    }),
    auditLogListResponseSchema,
    `${action} audit`
  ).items.length;
}
