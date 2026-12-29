import {
  adminRegisterResponseSchema,
  adminRegistrationCode,
  adminRegistrationSchema,
  adminUserSchema,
  auditLogListResponseSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { maxPendingAdminUsers } from "../src/modules/admin/auth/admin_registration.service.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, testConfig } from "./route_test_harness.js";

const person = {
  email: "synthetic-coworker@example.com",
  name: "Synthetic Co-worker",
  password: "synthetic-password"
};
// Above what one test sends from its single address.
const roomyLimits = { adminAuthRateLimitPerIp: 500 };

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function setUp({ open = true } = {}) {
  const harness = await buildTestApp(roomyLimits);
  const { app } = harness;
  const owner = await login(app);
  const send = (
    method: Method,
    path: string,
    payload?: Record<string, unknown>,
    token: string | null = owner.accessToken
  ) =>
    app.inject({
      method,
      url: `/v1/admin${path}`,
      ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      ...(payload ? { payload } : {})
    });
  const visitor = (method: Method, path: string, payload?: Record<string, unknown>) =>
    send(method, path, payload, null);
  const setOpen = (value: unknown) =>
    send("PATCH", "/settings/admin.registrationOpen", { value });
  const register = (changes: Partial<typeof person> = {}) =>
    visitor("POST", "/auth/register", { ...person, ...changes });
  const signIn = (password = person.password) =>
    visitor("POST", "/auth/login", { email: person.email, password });
  const accounts = async () =>
    expectResponseData(
      await send("GET", "/users"),
      adminUserSchema.array(),
      "admin users"
    );
  if (open) {
    expect((await setOpen(true)).statusCode).toBe(200);
  }
  return { ...harness, send, visitor, setOpen, register, signIn, accounts };
}

type Context = Awaited<ReturnType<typeof setUp>>;

async function registered(context: Context) {
  expect((await context.register()).statusCode).toBe(200);
  return (await context.accounts()).find(({ email }) => email === person.email)!;
}

describe("co-worker registration", () => {
  it("is closed until an owner opens it, and closes again", async () => {
    const context = await setUp({ open: false });
    const isOpen = async () =>
      expectResponseData(
        await context.visitor("GET", "/auth/registration"),
        adminRegistrationSchema,
        "admin registration"
      ).open;

    expect(await isOpen()).toBe(false);
    const refused = await context.register();
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.code).toBe("admin_registration_closed");
    expect((await context.setOpen("yes")).statusCode).toBe(400);

    await context.setOpen(true);
    expect(await isOpen()).toBe(true);
    await context.setOpen(false);
    expect((await context.register()).statusCode).toBe(409);
    expect(await context.accounts()).toHaveLength(1);
    await context.close();
  });

  it("lets nobody in before an owner approves", async () => {
    const context = await setUp();
    const user = await registered(context);
    expect(user).toMatchObject({ status: "pending", role: "viewer" });

    const waiting = await context.signIn();
    expect(waiting.statusCode).toBe(401);
    // Told apart from a wrong password, it would tell whose emails are free.
    const guessed = await context.signIn("another-password");
    for (const answer of [waiting, guessed]) {
      expect(answer.json().error.code).toBe("admin_credentials_invalid");
    }

    const approved = await context.send("PATCH", `/users/${user.id}`, {
      role: "content_editor",
      status: "active"
    });
    expect(approved.json().data).toMatchObject({
      role: "content_editor",
      status: "active"
    });
    expect((await context.signIn()).statusCode).toBe(200);
    await context.close();
  });

  it("lets only owners approve or reject", async () => {
    const context = await setUp();
    const user = await registered(context);
    const adminAccount = {
      email: "synthetic-admin@example.com",
      password: "synthetic-password"
    };
    await context.send("POST", "/users", {
      ...adminAccount,
      name: "Synthetic Admin",
      role: "admin"
    });
    const session = await context.visitor("POST", "/auth/login", adminAccount);
    const token = session.json().data.accessToken as string;

    for (const [method, payload] of [
      ["PATCH", { status: "active" }],
      ["DELETE", undefined]
    ] as const) {
      const answer = await context.send(method, `/users/${user.id}`, payload, token);
      expect(answer.statusCode).toBe(403);
    }
    expect((await context.signIn()).statusCode).toBe(401);
    await context.close();
  });

  it("rejects by deleting, and only what still waits", async () => {
    const context = await setUp();
    const user = await registered(context);

    expect((await context.send("DELETE", `/users/${user.id}`)).statusCode).toBe(200);
    expect((await context.signIn()).statusCode).toBe(401);
    expect((await context.send("DELETE", `/users/${user.id}`)).statusCode).toBe(404);

    const again = await registered(context);
    await context.send("PATCH", `/users/${again.id}`, { status: "active" });
    const refused = await context.send("DELETE", `/users/${again.id}`);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.code).toBe("admin_user_not_pending");
    expect((await context.signIn()).statusCode).toBe(200);

    const back = await context.send("PATCH", `/users/${again.id}`, {
      status: "pending"
    });
    expect(back.statusCode).toBe(400);
    await context.close();
  });

  it("answers the same for an email with an account and changes nothing", async () => {
    const context = await setUp();
    const first = await context.register();
    const taken = await context.register({
      email: testConfig.devAdminEmail.toUpperCase(),
      password: "a-strangers-password"
    });
    expect(taken.statusCode).toBe(first.statusCode);
    for (const answer of [first, taken]) {
      expectResponseData(answer, adminRegisterResponseSchema, "registration");
    }

    await context.register({ name: "Someone else", password: "another-password" });
    const accounts = await context.accounts();
    expect(accounts).toHaveLength(2);
    expect(accounts.find(({ email }) => email === person.email)!.name).toBe(
      person.name
    );
    expect((await login(context.app)).user.role).toBe("owner");
    await context.close();
  });

  it("shows the account's code only to who made it", async () => {
    const context = await setUp();
    const codeOf = async (password: string) =>
      (await context.register({ password })).json().data.registrationCode;
    const stranger = await codeOf("a-strangers-password");
    const coworker = await codeOf(person.password);
    const waiting = (await context.accounts()).find(
      ({ email }) => email === person.email
    )!;

    expect(stranger).toBe(adminRegistrationCode(waiting.id));
    expect(coworker).toMatch(/^\d{6}$/);
    expect(coworker).not.toBe(stranger);
    await context.close();
  });

  it("takes no role and no status from the person", async () => {
    const context = await setUp();
    const answer = await context.visitor("POST", "/auth/register", {
      ...person,
      role: "owner",
      status: "active"
    });
    expect(answer.statusCode).toBe(400);
    expect(await context.accounts()).toHaveLength(1);
    await context.close();
  });

  it("stops when too many wait", async () => {
    const context = await setUp();
    for (let index = 0; index < maxPendingAdminUsers; index += 1) {
      const answer = await context.register({ email: `synthetic-${index}@example.com` });
      expect(answer.statusCode).toBe(200);
    }
    const refused = await context.register();
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.code).toBe("admin_registration_full");
    await context.close();
  }, 30_000);

  it("records who registered and who rejected, without the email", async () => {
    const context = await setUp();
    const user = await registered(context);
    await context.send("DELETE", `/users/${user.id}`);

    const logs = expectResponseData(
      await context.send("GET", "/audit-logs?resourceType=admin_user"),
      auditLogListResponseSchema,
      "audit logs"
    ).items.filter(({ resourceId }) => resourceId === user.id);
    expect(logs.map(({ action }) => action).sort()).toEqual([
      "admin.user.register",
      "admin.user.reject"
    ]);
    expect(
      logs.find(({ action }) => action === "admin.user.register")!.actorUserId
    ).toBeNull();
    expect(JSON.stringify(logs)).not.toContain(person.email);
    await context.close();
  });
});

it("limits how often one address may register", async () => {
  const harness = await buildTestApp({ adminAuthRateLimitPerIp: 2 });
  const register = () =>
    harness.app.inject({
      method: "POST",
      url: "/v1/admin/auth/register",
      payload: person
    });
  expect((await register()).statusCode).toBe(409);
  expect((await register()).statusCode).toBe(409);
  expect((await register()).statusCode).toBe(429);
  await harness.close();
});
