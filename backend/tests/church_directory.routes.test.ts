import {
  adminLoginResponseSchema,
  directoryHouseholdSchema,
  directoryImportPreviewSchema,
  directoryImportResultSchema,
  directoryOverviewSchema,
  memberDirectoryHouseholdDetailSchema,
  memberDirectoryResponseSchema,
  myDirectoryEntryResponseSchema,
  type DirectoryHousehold
} from "@mbc/api-contracts";
import { eq, inArray, like } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createManagedDb } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  churchDirectoryHouseholds,
  churchDirectoryImports
} from "../src/shared/db/schema/church_directory.js";
import { users } from "../src/shared/db/schema/members.js";
import { appSettings } from "../src/shared/db/schema/settings.js";
import { auditRowsFor } from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, loginMember, testConfig } from "./route_test_harness.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
const adminEmail = "directory-admin@example.com";
const viewerEmail = "directory-viewer@example.com";
const memberDomain = "directory-member.example.com";
const remoteAddress = "203.0.113.78";
const photoBytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
const adult = {
  id: null,
  nameZh: "陈大卫",
  nameEn: "David Chen",
  isChild: false,
  isShown: true,
  phone: "+1 (555) 010-0100",
  email: "david@example.com",
  showsPhone: true,
  showsEmail: true
};
const wife = {
  ...adult,
  nameZh: "李美恩",
  nameEn: "Grace Li",
  phone: "555-010-0101",
  email: ""
};
const child = {
  ...adult,
  nameZh: "陈以诺",
  nameEn: "Enoch",
  isChild: true,
  phone: "",
  email: ""
};

async function cleanUpDatabase() {
  const { db, close } = createManagedDb(databaseUrl!);
  await db.delete(churchDirectoryHouseholds);
  await db.delete(churchDirectoryImports);
  await db.delete(users).where(like(users.email, `%@${memberDomain}`));
  await db
    .delete(appSettings)
    .where(eq(appSettings.key, "features.directoryEnabled"));
  await db
    .delete(auditLogs)
    .where(eq(auditLogs.resourceType, "directory_household"));
  await db
    .delete(adminUsers)
    .where(inArray(adminUsers.email, [viewerEmail, adminEmail]));
  await close();
}

// The same requests, answered from memory and from Postgres.
describe.each(databaseUrl ? ["memory", "Postgres"] : ["memory"])(
  "church directory in %s",
  (store) => {
    const closers: (() => Promise<unknown>)[] = [];
    afterEach(async () => {
      for (const close of closers.splice(0)) await close();
    });

    async function setup() {
      const inPostgres = store === "Postgres";
      const { app, close, mediaUploadDir } = await buildTestApp({
        devAdminEmail: adminEmail,
        ...(inPostgres
          ? {
              useMockData: false,
              databaseUrl,
              adminAuthRateLimitPerIp: 1_000_000,
              memberAuthRateLimitPerIp: 1_000_000
            }
          : {})
      });
      closers.push(close);
      if (inPostgres) closers.unshift(cleanUpDatabase);
      const signIn = async (email: string, password: string) =>
        expectResponseData(
          await app.inject({
            method: "POST",
            url: "/v1/admin/auth/login",
            remoteAddress,
            payload: { email, password }
          }),
          adminLoginResponseSchema
        ).accessToken;
      const admin = await signIn(adminEmail, testConfig.devAdminPassword);
      const send = (
        method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE",
        url: string,
        { token = admin, ...rest }: Record<string, unknown> = {}
      ) =>
        app.inject({
          method,
          url: `/v1${url}`,
          headers: {
            ...(token ? { authorization: `Bearer ${String(token)}` } : {}),
            ...((rest.headers as object) ?? {})
          },
          ...(rest.payload === undefined ? {} : { payload: rest.payload as object })
        });
      const save = async (
        people: object[],
        { id = randomUUID() as string, revision = 0, city = "Example City" } = {}
      ) =>
        send("PUT", `/admin/directory/households/${id}`, {
          payload: { expectedRevision: revision, household: { city, people } }
        });
      const saved = async (...input: Parameters<typeof save>) =>
        expectResponseData(await save(...input), directoryHouseholdSchema);
      const upload = (household: DirectoryHousehold, personId?: string, type = "image/jpeg") =>
        send(
          "POST",
          `/admin/directory/households/${household.id}/photo${personId ? `?personId=${personId}` : ""}`,
          { headers: { "content-type": type }, payload: photoBytes }
        );
      const member = (name = "member") =>
        loginMember(app, {
          email: `${name}-${randomUUID()}@${memberDomain}`,
          displayName: "Synthetic Member"
        });
      const overview = async () =>
        expectResponseData(
          await send("GET", "/admin/directory"),
          directoryOverviewSchema
        ).households;
      /** How many photo files are stored. */
      const files = async () =>
        (await readdir(join(mediaUploadDir, "media")).catch(() => [])).length;
      return { app, admin, send, save, saved, upload, member, overview, signIn, files };
    }

    const again = (household: DirectoryHousehold) =>
      household.people.map(
        ({ id, nameZh, nameEn, isChild, isShown, phone, email, showsPhone, showsEmail }) => ({
          id,
          nameZh,
          nameEn,
          isChild,
          isShown,
          phone,
          email,
          showsPhone,
          showsEmail
        })
      );

    it("shows members only who is shown, and contacts only in the household", async () => {
      const { send, saved, member } = await setup();
      const family = await saved([
        adult,
        { ...wife, showsPhone: false },
        { ...child, isShown: false }
      ]);
      await saved([{ ...adult, nameZh: "未公开", isShown: false }]);
      await saved([
        { ...adult, nameZh: "未公开", isShown: false },
        child
      ]);
      const { accessToken } = await member();

      expect((await send("GET", "/directory", { token: null })).statusCode).toBe(401);
      expect((await send("GET", "/directory")).statusCode).toBe(401);
      const list = await send("GET", "/directory", { token: accessToken });
      const { households } = expectResponseData(list, memberDirectoryResponseSchema);
      expect(households).toMatchObject([
        { id: family.id, city: "Example City", people: [{ nameZh: "陈大卫" }, { nameZh: "李美恩" }] }
      ]);
      expect(list.body).not.toMatch(/010-01|example\.com/);
      const opened = expectResponseData(
        await send("GET", `/directory/households/${family.id}`, { token: accessToken }),
        memberDirectoryHouseholdDetailSchema
      );
      expect(opened.people).toMatchObject([
        { phone: adult.phone, email: adult.email },
        { phone: null, email: null }
      ]);
    });

    it("refuses an old editor, an unknown person and a child's contacts", async () => {
      const { save, saved, send } = await setup();
      const family = await saved([adult, child]);
      const next = await saved([...again(family), wife], { id: family.id, revision: 1 });
      expect(next).toMatchObject({ revision: 2, people: [{}, {}, { nameEn: "Grace Li" }] });
      for (const answer of [
        await save([adult], { id: family.id, revision: 1 }),
        await save([adult], { id: family.id }),
        await save([{ ...adult, id: randomUUID() }], { id: family.id, revision: 2 }),
        await send("DELETE", `/admin/directory/households/${family.id}?expectedRevision=1`)
      ]) {
        expect(answer.statusCode).toBe(409);
        expect(answer.json().error.code).toBe("directory_state_changed");
      }
      for (const people of [
        [{ ...adult, nameZh: " ", nameEn: "" }],
        [adult, { ...child, phone: "555-010-0102" }],
        [child],
        [{ ...adult, phone: "call me" }]
      ]) {
        expect((await save(people)).statusCode).toBe(400);
      }
    });

    it("keeps photos private, replaces them and lets them go with their owner", async () => {
      const { send, saved, upload, member, overview, files } = await setup();
      const family = await saved([adult, wife, child]);
      const [husband, , son] = family.people;
      const withFamily = expectResponseData(await upload(family), directoryHouseholdSchema);
      expect(withFamily).toMatchObject({ revision: 1 });
      const first = withFamily.photoId!;
      const { accessToken } = await member();
      const read = (id: string, token: string | null = accessToken) =>
        send("GET", `/directory/photos/${id}`, { token });
      expect((await read(first, null)).statusCode).toBe(401);
      const photo = await read(first);
      expect(photo.rawPayload.equals(photoBytes)).toBe(true);
      expect(photo.headers["cache-control"]).toBe("no-store");
      expect((await send("GET", `/media/${first}/content`, { token: null })).statusCode).toBe(404);

      const replaced = expectResponseData(await upload(family), directoryHouseholdSchema);
      expect(replaced.photoId).not.toBe(first);
      expect((await read(first)).statusCode).toBe(404);
      const withPerson = expectResponseData(
        await upload(family, husband!.id),
        directoryHouseholdSchema
      );
      const own = withPerson.people[0]!.photoId!;
      expect(await files()).toBe(2);
      expect((await upload(family, son!.id)).statusCode).toBe(404);
      expect((await upload(family, undefined, "image/gif")).statusCode).toBe(400);
      expect((await upload(family, undefined, "image/png")).statusCode).toBe(400);

      // Hidden: co-workers still see the photo, members do not.
      const hidden = await saved(
        again(withPerson).map((person, index) =>
          index === 0 ? { ...person, isShown: false } : person
        ),
        { id: family.id, revision: 1 }
      );
      expect((await read(own)).statusCode).toBe(404);
      expect((await send("GET", `/admin/directory/photos/${own}`)).statusCode).toBe(200);

      // Out of the family: the photo goes too.
      await saved(again(hidden).slice(1), { id: family.id, revision: 2 });
      expect((await send("GET", `/admin/directory/photos/${own}`)).statusCode).toBe(404);
      expect(await files()).toBe(1);
      const removed = expectResponseData(
        await send("DELETE", `/admin/directory/households/${family.id}/photo`),
        directoryHouseholdSchema
      );
      expect(removed.photoId).toBeNull();
      expect(
        (await send("DELETE", `/admin/directory/households/${family.id}?expectedRevision=3`)).statusCode
      ).toBe(200);
      expect(await overview()).toEqual([]);
      expect(await files()).toBe(0);
    });

    it("lists by who is shown, not by who is not", async () => {
      const { send, saved, member } = await setup();
      const named = (nameZh: string, isShown = true) => ({ ...adult, nameZh, isShown });
      await saved([named("周二")]);
      await saved([named("陈一")]);
      await saved([named("张三", false), named("安娜")]);
      const { accessToken } = await member();
      const { households } = expectResponseData(
        await send("GET", "/directory", { token: accessToken }),
        memberDirectoryResponseSchema
      );
      expect(households.map(({ people }) => people[0]!.nameZh)).toEqual(["安娜", "陈一", "周二"]);
    });

    it("keeps hidden what a person hid when they are marked a child by mistake", async () => {
      const { send, saved, member } = await setup();
      const owner = await member();
      const family = await saved([adult, wife]);
      const linked = expectResponseData(
        await send("PUT", `/admin/directory/people/${family.people[0]!.id}/account`, {
          payload: { memberId: owner.memberId }
        }),
        directoryHouseholdSchema
      );
      await send("PATCH", "/me/directory", { token: owner.accessToken, payload: { hidesPhone: true } });
      const [person, other] = again(linked);
      const asChild = await saved(
        [{ ...person!, isChild: true, phone: "", email: "" }, other!],
        { id: family.id, revision: 2 }
      );
      expect(asChild.people[0]).toMatchObject({ account: null, showsPhone: false, showsEmail: true });
    });

    it("links an account, whose member hides their own number until it ends", async () => {
      const { send, saved, member, overview } = await setup();
      const owner = await member();
      const other = await member("other");
      const email = async (id: string) =>
        (await send("GET", `/admin/members/${id}`)).json().data.email as string;
      const family = await saved([
        { ...adult, email: (await email(owner.memberId)).toUpperCase() },
        wife,
        child
      ]);
      const [husband, mother, son] = family.people;
      expect(husband!.suggestedAccount).toMatchObject({ id: owner.memberId });
      expect(mother!.suggestedAccount).toBeNull();

      const link = (personId: string, memberId: string | null) =>
        send("PUT", `/admin/directory/people/${personId}/account`, { payload: { memberId } });
      const linked = expectResponseData(
        await link(husband!.id, owner.memberId),
        directoryHouseholdSchema
      );
      expect(linked.people[0]).toMatchObject({
        account: { id: owner.memberId },
        suggestedAccount: null
      });
      expect((await link(mother!.id, owner.memberId)).json().error.code).toBe(
        "directory_account_taken"
      );
      expect((await link(son!.id, other.memberId)).statusCode).toBe(404);
      expect((await link(mother!.id, randomUUID())).statusCode).toBe(404);

      const own = (token: string) => send("GET", "/me/directory", { token });
      expect(expectResponseData(await own(other.accessToken), myDirectoryEntryResponseSchema)).toEqual({ entry: null });
      const hide = await send("PATCH", "/me/directory", {
        token: owner.accessToken,
        payload: { hidesPhone: true }
      });
      expect(expectResponseData(hide, myDirectoryEntryResponseSchema).entry).toMatchObject({
        nameZh: "陈大卫",
        hidesPhone: true,
        hidesEmail: false
      });
      expect(
        (await send("PATCH", "/me/directory", { token: other.accessToken, payload: { hidesPhone: true } })).statusCode
      ).toBe(404);
      const phone = async () =>
        expectResponseData(
          await send("GET", `/directory/households/${family.id}`, { token: other.accessToken }),
          memberDirectoryHouseholdDetailSchema
        ).people[0]!.phone;
      expect(await phone()).toBeNull();
      // A co-worker's save does not show it again, nor does ending the link.
      await saved(again(linked), { id: family.id, revision: linked.revision });
      expect(await phone()).toBeNull();
      const unlinked = expectResponseData(await link(husband!.id, null), directoryHouseholdSchema);
      expect(unlinked.people[0]).toMatchObject({
        account: null,
        isShown: true,
        showsPhone: false,
        showsEmail: true,
        hidesPhone: false
      });

      // The account deleted: the person stays, hidden.
      await link(husband!.id, owner.memberId);
      expect((await send("DELETE", "/member/account", { token: owner.accessToken })).statusCode).toBe(200);
      const [after] = await overview();
      expect(after!.people[0]).toMatchObject({ account: null, isShown: false, nameZh: "陈大卫" });
    });

    it("imports a checked list once, with nobody twice", async () => {
      const { send, saved, overview, admin, app } = await setup();
      await saved([adult]);
      const csv = [
        "\uFEFF家庭,中文名,英文名,大人或孩子,城市,电话,邮箱,在 App 显示",
        '王家,王约翰,"Wang, John",大人,Example City,555-010-0110,,是',
        "王家,王小明,,孩子,,,,是",
        "",
        ",,David Chen,,,,,"
      ].join("\r\n");
      const preview = async (text: string) =>
        expectResponseData(
          await send("POST", "/admin/directory/import/preview", { payload: { csv: text } }),
          directoryImportPreviewSchema
        );
      const good = await preview(csv);
      expect(good).toMatchObject({
        problems: [],
        households: [
          {
            line: 2,
            city: "Example City",
            sameAs: [],
            people: [{ nameEn: "Wang, John", isShown: true }, { isChild: true }]
          },
          { line: 5, sameAs: ["陈大卫"], people: [{ isShown: false }] }
        ]
      });
      const importId = randomUUID();
      const run = (skipLines: number[]) =>
        send("POST", "/admin/directory/import", { payload: { csv, importId, skipLines } });
      const results = await Promise.all([run([5]), run([5])]);
      for (const result of results) {
        expect(expectResponseData(result, directoryImportResultSchema)).toEqual({
          householdCount: 1,
          personCount: 2
        });
      }
      expect(await overview()).toHaveLength(2);
      // The same submission with another choice adds nothing and says so.
      expect((await run([])).json().error.code).toBe("idempotency_conflict");
      expect(await overview()).toHaveLength(2);

      const bad = await preview(
        [
          "Family;Name;Role;Phone;Email;City;Show in the App",
          "A;Ann;adult;12;x;One;maybe",
          "A;;child;555-010-0111;;Two;",
          "B;Bo;pet;;;;",
          "C;Cy;child;;;;"
        ].join("\n")
      );
      expect(bad.problems.map(({ line, code }) => `${line} ${code}`)).toEqual([
        "2 shown_unknown",
        "2 phone_invalid",
        "2 email_invalid",
        "3 name_missing",
        "3 child_contact",
        "3 city_differs",
        "4 role_unknown",
        "5 adult_missing"
      ]);
      const codes = async (text: string) =>
        (await preview(text)).problems.map(({ line, code }) => `${line} ${code}`);
      expect(await codes("姓名,电话,手机\n陈,,6265550100")).toEqual(["1 column_repeated"]);
      expect(await codes('Name,City\nAnn,"One\nBob,Two')).toEqual(["2 cells_broken"]);
      expect(await codes('Name,City\nAnn, "New York, NY"')).toEqual(["2 cells_broken"]);
      expect(await codes("Name\n???")).toEqual(["2 text_unreadable"]);
      expect(await codes("Household,Name\n??,Ann\n??,Bob")).toEqual([
        "2 text_unreadable",
        "3 text_unreadable"
      ]);
      expect(await codes("Name,Phone,\nAnn,555-010-0113,555-010-0114")).toEqual(["2 cells_broken"]);
      expect(await codes('Name,City,Birthday\nAnn, "New York, NY"')).toEqual(["2 cells_broken"]);
      expect(await codes('Name,Notes\nAnn,"one\ntwo"\nBob,')).toEqual([]);
      expect(await codes('Name,Notes\nAnn,"one\nBob,two\nCy,"')).toEqual(["2 cells_broken"]);
      expect(await preview("Name,Cell,Birthday,Tele\u0301fono fijo\nAnn,555-010-0112,May 1,")).toMatchObject({
        problems: [],
        ignoredColumns: ["Birthday", "Tele\u0301fono fijo"],
        households: [{ people: [{ phone: "555-010-0112" }] }]
      });
      expect((await preview("Phone\n1")).problems).toEqual([
        { line: 1, code: "name_column_missing" }
      ]);
      expect(
        (await send("POST", "/admin/directory/import", {
          payload: { csv: "Phone\n1", importId: randomUUID(), skipLines: [] }
        })).json().error.code
      ).toBe("directory_import_invalid");

      const rows = await auditRowsFor(app, admin, "directory_household.import", "directory_household");
      expect(rows.filter((row) => row.resourceId === importId)).toHaveLength(1);
    });

    it("logs which parts changed, never what they hold", async () => {
      const { saved, app, admin } = await setup();
      const family = await saved([adult]);
      const [person] = again(family);
      await saved([{ ...person!, phone: "555-010-0199", isShown: false }], {
        id: family.id,
        revision: 1,
        city: "Elsewhere"
      });
      const rows = (
        await auditRowsFor(app, admin, "directory_household.save", "directory_household")
      ).filter((row) => row.resourceId === family.id);
      expect(rows).toHaveLength(2);
      const change = rows.find((row) => row.beforeJson)!;
      expect(change).toMatchObject({
        beforeJson: { peopleCount: 1, shownCount: 1 },
        afterJson: { shownCount: 0, changedFields: ["city", "shown", "phone"] }
      });
      // Not "555" alone, which a random id can hold.
      expect(JSON.stringify(rows)).not.toMatch(/010-01|David|陈大卫|Elsewhere/);
    });

    it("closes for members with its switch, and is not for every co-worker", async () => {
      const { send, member, signIn, saved } = await setup();
      await saved([adult]);
      const { accessToken } = await member();
      await send("PATCH", "/admin/settings/features.directoryEnabled", { payload: { value: false } });
      const closed = await send("GET", "/directory", { token: accessToken });
      expect(closed.json().error.code).toBe("feature_disabled");
      expect((await send("GET", "/admin/directory")).statusCode).toBe(200);

      await send("POST", "/admin/users", {
        payload: { email: viewerEmail, name: "Viewer", role: "viewer", password: "ViewerPass123!" }
      });
      const viewer = await signIn(viewerEmail, "ViewerPass123!");
      expect((await send("GET", "/admin/directory", { token: viewer })).statusCode).toBe(403);
    });

    it("stops a member who opens household after household", async () => {
      const { send, member, saved } = await setup();
      const { id } = await saved([adult]);
      const { accessToken } = await member();
      const open = () => send("GET", `/directory/households/${id}`, { token: accessToken });
      for (let count = 0; count < 60; count += 1) {
        expect((await open()).statusCode).toBe(200);
      }
      const stopped = await open();
      expect(stopped.statusCode).toBe(429);
      expect(stopped.headers["retry-after"]).toBeDefined();
      expect((await send("GET", "/directory", { token: accessToken })).statusCode).toBe(200);
    });
  }
);

describe("who can sign up", () => {
  it("waits for a co-worker unless the church turns that off", async () => {
    vi.resetModules();
    const { seedSettingByKey } = await import(
      "../src/modules/settings/settings_seed_data.js"
    );
    expect(seedSettingByKey.get("member.requireAdminApproval")!.value).toBe(true);
  });
});
