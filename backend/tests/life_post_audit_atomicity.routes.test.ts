import { randomUUID } from "node:crypto";
import {
  adminNotificationDeliveryListResponseSchema,
  auditLogListResponseSchema,
  lifePostListResponseSchema,
  lifePostSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type InjectResponse = Awaited<ReturnType<TestApp["inject"]>>;

type ChangeContext = {
  app: TestApp;
  adminToken: string;
  // The post the change is made to, when it exists beforehand.
  post: { id: string; revision: number } | null;
};

type LifePostState = {
  // status, visibility and revision of the synthetic posts.
  posts: string[];
  // Life post and weekly bulletin push delivery tasks.
  deliveries: number;
};

type AuditedChange = {
  change: string;
  action: string;
  prepare: (context: ChangeContext) => Promise<void>;
  send: (context: ChangeContext) => Promise<InjectResponse>;
  before: LifePostState;
  after: LifePostState;
  afterJson?: Record<string, unknown>;
};

const title = "Audit atomicity Life post";
const none = { posts: [], deliveries: 0 };
const notification = { title: "Life update", body: "Synthetic publish copy." };

/**
 * A Life post change and its audit row commit in one transaction. When the
 * audit write fails, the change rolls back too, so the request answers 500
 * with nothing changed and the retry, with the same revision, makes the
 * change once and audits it once. A publish that asks for the App
 * notification creates its push delivery only for the publish that
 * committed.
 */
const auditedChanges: AuditedChange[] = [
  {
    change: "create",
    action: "life_post.create",
    prepare: async () => undefined,
    send: ({ app, adminToken }) =>
      app.inject({
        method: "POST",
        url: "/v1/admin/life-posts",
        headers: authorization(adminToken),
        payload: { clientRequestId: randomUUID(), type: "announcement", title, body: "Synthetic body." }
      }),
    before: none,
    after: { ...none, posts: ["draft private r0"] }
  },
  {
    change: "update",
    action: "life_post.update",
    prepare: createDraft("announcement"),
    send: (context) =>
      postChange(context, "PATCH", "", { body: "Edited synthetic body." }),
    before: { ...none, posts: ["draft private r0"] },
    after: { ...none, posts: ["draft private r1"] }
  },
  {
    change: "publish",
    action: "life_post.publish",
    prepare: createDraft("announcement"),
    send: (context) =>
      postChange(context, "POST", "/publish", {
        visibility: "public",
        notifyApp: true,
        notification
      }),
    before: { ...none, posts: ["draft private r0"] },
    after: { posts: ["published public r1"], deliveries: 1 },
    afterJson: {
      notification: { requested: true, type: "life_post_published" }
    }
  },
  {
    change: "publish-weekly-bulletin",
    action: "life_post.publish",
    prepare: createDraft("weekly_bulletin"),
    send: (context) =>
      postChange(context, "POST", "/publish", {
        visibility: "public",
        notifyApp: true,
        notification
      }),
    before: { ...none, posts: ["draft private r0"] },
    after: { posts: ["published public r1"], deliveries: 1 },
    afterJson: {
      notification: { requested: true, type: "weekly_bulletin_published" }
    }
  },
  {
    change: "publish-without-notification",
    action: "life_post.publish",
    prepare: createDraft("announcement"),
    send: (context) =>
      postChange(context, "POST", "/publish", { visibility: "members" }),
    before: { ...none, posts: ["draft private r0"] },
    after: { ...none, posts: ["published members r1"] },
    afterJson: { notification: { requested: false } }
  },
  {
    change: "submit-review",
    action: "life_post.submit_review",
    prepare: createDraft("announcement"),
    send: (context) => postChange(context, "POST", "/submit-review"),
    before: { ...none, posts: ["draft private r0"] },
    after: { ...none, posts: ["needs_review private r1"] }
  },
  {
    change: "return-draft",
    action: "life_post.return_draft",
    prepare: async (context) => {
      await createDraft("announcement")(context);
      await expectPost(context, postChange(context, "POST", "/submit-review"));
    },
    send: (context) => postChange(context, "POST", "/return-draft"),
    before: { ...none, posts: ["needs_review private r1"] },
    after: { ...none, posts: ["draft private r2"] }
  },
  {
    change: "archive",
    action: "life_post.archive",
    prepare: createDraft("announcement"),
    send: (context) => postChange(context, "POST", "/archive"),
    before: { ...none, posts: ["draft private r0"] },
    after: { ...none, posts: ["archived private r1"] }
  },
  {
    change: "withdrawing",
    action: "life_post.return_draft",
    prepare: async (context) => {
      await createDraft("announcement")(context);
      await expectPost(
        context,
        postChange(context, "POST", "/publish", { visibility: "public" })
      );
    },
    send: (context) => postChange(context, "POST", "/return-draft"),
    before: { ...none, posts: ["published public r1"] },
    after: { ...none, posts: ["draft public r2"] }
  },
  {
    change: "delete",
    action: "life_post.delete",
    prepare: createDraft("announcement"),
    send: (context) => postChange(context, "DELETE", ""),
    before: { ...none, posts: ["draft private r0"] },
    after: none
  }
];

describe("Life post audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $change back with its failed audit and audits the retry once",
    async (audited) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken: adminToken } = await login(app);
      await registerGuestDevice(app);
      const context: ChangeContext = { app, adminToken, post: null };
      await audited.prepare(context);

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await audited.send(context);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await lifePostState(context)).toEqual(audited.before);

      const retried = await audited.send(context);
      expect(retried.statusCode).toBe(200);
      expect(await lifePostState(context)).toEqual(audited.after);
      const rows = (await auditRows(context)).filter(
        (row) => row.action === audited.action
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]?.actorUserId).not.toBeNull();
      if (audited.afterJson) {
        expect(rows[0]?.afterJson).toMatchObject(audited.afterJson);
      }

      await harness.close();
    }
  );
});

function createDraft(type: "announcement" | "weekly_bulletin") {
  return async (context: ChangeContext) => {
    await expectPost(
      context,
      context.app.inject({
        method: "POST",
        url: "/v1/admin/life-posts",
        headers: authorization(context.adminToken),
        payload: { clientRequestId: randomUUID(), type, title, body: "Synthetic body." }
      })
    );
  };
}

function postChange(
  { app, adminToken, post }: ChangeContext,
  method: "PATCH" | "POST" | "DELETE",
  path: string,
  payload?: Record<string, unknown>
) {
  return app.inject({
    method,
    url: `/v1/admin/life-posts/${post!.id}${path}`,
    headers: {
      ...authorization(adminToken),
      "x-life-post-revision": String(post!.revision)
    },
    ...(payload ? { payload } : {})
  });
}

async function expectPost(
  context: ChangeContext,
  response: Promise<InjectResponse>
) {
  context.post = expectResponseData(
    await response,
    lifePostSchema,
    "prepared Life post change"
  );
}

// A guest device, so a publish push creates a delivery task.
async function registerGuestDevice(app: TestApp) {
  const response = await app.inject({
    method: "PUT",
    url: "/v1/app/devices/push-token",
    payload: {
      installationId: "life-post-audit-atomicity-device",
      platform: "android",
      provider: "fcm",
      pushToken: "token-life-post-audit-atomicity-abcdefghijklmnopqrstuvwxyz",
      permissionStatus: "authorized",
      locale: "en"
    }
  });
  expect(response.statusCode).toBe(200);
}

async function lifePostState(context: ChangeContext): Promise<LifePostState> {
  const { app, adminToken } = context;
  const posts = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/life-posts?limit=50&query=${encodeURIComponent(title)}`,
      headers: authorization(adminToken)
    }),
    lifePostListResponseSchema,
    "audited Life posts"
  ).items;
  let deliveries = 0;
  for (const type of ["life_post_published", "weekly_bulletin_published"]) {
    deliveries += expectResponseData(
      await app.inject({
        method: "GET",
        url: `/v1/admin/notifications/deliveries?type=${type}`,
        headers: authorization(adminToken)
      }),
      adminNotificationDeliveryListResponseSchema,
      `${type} deliveries`
    ).items.length;
  }
  return {
    posts: posts.map(
      (post) => `${post.status} ${post.visibility} r${post.revision}`
    ),
    deliveries
  };
}

async function auditRows({ app, adminToken }: ChangeContext) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/audit-logs?resourceType=life_post&limit=50",
      headers: authorization(adminToken)
    }),
    auditLogListResponseSchema,
    "Life post audit"
  ).items;
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
