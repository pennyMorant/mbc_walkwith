import { FailedAnswer, usePageHarness } from "./support/page_harness";

import {
  type DirectoryHousehold,
  directoryHouseholdSchema,
  directoryImportHeadings
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import {
  directoryTemplate,
  useDirectoryImport
} from "../src/features/church-directory/composables/use_directory_import";
import { useDirectoryPage } from "../src/features/church-directory/composables/use_directory_page";
import {
  householdShown,
  matchesDirectorySearch
} from "../src/features/church-directory/directory_models";
import { useI18n } from "../src/core/i18n/i18n";
import { readListText } from "../src/features/church-directory/read_list_text";

const api = usePageHarness();
const id = (number: number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;

function person(number: number, values: Partial<DirectoryHousehold["people"][number]> = {}) {
  return {
    id: id(number),
    nameZh: "陈大卫",
    nameEn: "David Chen",
    isChild: false,
    isShown: true,
    phone: "555-010-0100",
    email: "",
    showsPhone: true,
    showsEmail: true,
    hidesPhone: false,
    hidesEmail: false,
    photoId: null,
    account: null,
    suggestedAccount: null,
    ...values
  };
}

function household(values: Partial<DirectoryHousehold> = {}): DirectoryHousehold {
  return directoryHouseholdSchema.parse({
    id: id(1),
    city: "Example City",
    photoId: null,
    people: [person(11)],
    revision: 1,
    updatedAt: "2026-12-27T00:00:00.000Z",
    ...values
  });
}

async function open(stored = household()) {
  api.on("GET /directory", () => ({ households: [stored] }));
  const page = api.runController(useDirectoryPage);
  await api.settle();
  const puts = () => api.sent.filter((request) => request.method === "PUT");
  return { page, puts, stored };
}

/** Answers the PUT of any household, whose id the page makes up. */
function watchPuts(answer: (request: { url: URL }) => unknown) {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (init?.method === "PUT") {
      api.on(`PUT ${url.pathname.replace(/^.*\/admin(?=\/)/, "")}`, answer);
    }
    return real(input, init);
  }) as typeof fetch;
  return () => void (globalThis.fetch = real);
}

describe("the church directory page", () => {
  test("asks for a name and an adult, and leaves out a child's contact details", async () => {
    const { page, puts } = await open();
    page.create();
    page.save();
    expect(puts()).toHaveLength(0);
    const [first] = page.form.people;
    expect(page.check.errors.value[`${first!.key}.name`]).toHaveLength(1);

    first!.nameEn = "Enoch";
    first!.isChild = true;
    first!.phone = "555-010-0100";
    page.save();
    expect(page.check.errors.value.adult).toHaveLength(1);
    page.form.people.push({ ...first!, key: "parent", isChild: false, phone: "x" });
    page.save();
    expect(page.check.errors.value["parent.phone"]).toHaveLength(1);
    page.form.people[1]!.phone = "";
    page.save();
    await api.settle();
    expect(puts()[0]!.body).toMatchObject({
      expectedRevision: 0,
      household: { people: [{ id: null, isChild: true, phone: "" }, { isChild: false }] }
    });
  });

  test("sends a new household again under the same id", async () => {
    const { page, puts } = await open();
    page.create();
    page.form.people[0]!.nameZh = "王约翰";
    page.save();
    await api.settle();
    page.save();
    await api.settle();
    expect(puts()).toHaveLength(2);
    expect(puts()[0]!.path).toBe(puts()[1]!.path);
  });

  test("keeps what is typed while a photo or link is saved beside it", async () => {
    const account = { id: id(21), displayName: "David", email: "david@example.com" };
    const { page, stored } = await open(household({ people: [person(11, { account })] }));
    page.open(stored);
    page.form.city = "Elsewhere";
    api.on(`PUT /directory/people/${id(11)}/account`, () => ({
      ...stored,
      revision: 2,
      people: [person(11, { showsPhone: false })]
    }));
    page.link(id(11), null);
    await api.settle();
    expect(page.form.city).toBe("Elsewhere");
    expect(page.form.people[0]!.showsPhone).toBe(false);
    expect(page.household.value!.revision).toBe(2);
  });

  test("does not save over a co-worker's change a photo's answer brought along", async () => {
    const { page, stored } = await open();
    page.open(stored);
    page.form.city = "Elsewhere";
    // A photo is no new revision, so this 2 is the co-worker's.
    api.on(`POST /directory/households/${id(1)}/photo`, () => ({ ...stored, city: "Newer", photoId: id(31), revision: 2 }));
    for (let upload = 0; upload < 2; upload += 1) {
      page.uploadPhoto(null, new File(["photo"], "family.jpg", { type: "image/jpeg" }));
      await api.settle();
      expect(page.household.value).toMatchObject({ revision: 1, photoId: id(31) });
    }
    page.uploadPhoto(null, new File(["photo"], "family.gif", { type: "image/gif" }));
    expect(page.errorMessage.value).not.toBe("");
  });

  test("shows the saved values in a household opened again while it was saving", async () => {
    const { page, stored } = await open();
    api.on(`PUT /directory/households/${id(1)}`, async ({ body }) => {
      await Bun.sleep(10);
      return { ...stored, city: (body as { household: { city: string } }).household.city, revision: 2 };
    });
    page.open(stored);
    page.form.city = "Newer";
    page.save();
    page.open(stored);
    expect(page.form.city).toBe("Example City");
    await api.settle(40);
    expect(page.form.city).toBe("Newer");

    // Edited since: what was typed on the old values is not saved over them.
    page.form.city = "Newest";
    page.save();
    page.open(stored);
    page.form.people[0]!.nameEn = "Dave";
    await api.settle(40);
    expect(page.household.value!.revision).toBe(1);
  });

  test("takes a save sent again after a lost answer as saved", async () => {
    const { page } = await open();
    page.create();
    page.form.people[0]!.nameZh = "王约翰";
    let sent = "";
    api.on("GET /directory", () => ({
      households: [household({ id: sent, city: "", people: [person(12, { nameZh: "王约翰", nameEn: "", phone: "", isShown: false })] })]
    }));
    const refuse = ({ url }: { url: URL }) => {
      sent = url.pathname.split("/").at(-1)!;
      throw new FailedAnswer(409, "directory_state_changed", "refresh");
    };
    const stop = watchPuts(refuse);
    page.save();
    await api.settle(40);
    stop();
    expect(page.errorMessage.value).toBe("");
    expect(page.household.value).toMatchObject({ id: sent, revision: 1 });
    expect(page.form.people[0]!.id).toBe(id(12));
  });

  test("says when another co-worker was first and keeps the form", async () => {
    const { page, stored } = await open();
    page.open(stored);
    page.form.city = "Elsewhere";
    api.on(`PUT /directory/households/${id(1)}`, () => {
      throw new FailedAnswer(409, "directory_state_changed", "refresh");
    });
    page.save();
    await api.settle();
    expect(page.errorMessage.value).not.toBe("");
    expect(page.form.city).toBe("Elsewhere");
    expect(page.editor.drawer.value).toBe(true);
  });

  test("asks before it deletes", async () => {
    const { page, stored } = await open();
    page.open(stored);
    page.remove();
    expect(api.sent.some(({ method }) => method === "DELETE")).toBe(false);
    api.on(`DELETE /directory/households/${id(1)}`, () => ({ deleted: true }));
    page.confirm.confirm();
    await api.settle();
    expect(page.editor.drawer.value).toBe(false);
  });

  test("finds by name, city and digits, and says who shows", () => {
    const family = household({
      people: [person(11), person(12, { nameZh: "陈以诺", nameEn: "", isChild: true, isShown: false, phone: "" })]
    });
    for (const text of ["以诺", "DAVID", "example", "0100", "(555) 010"]) {
      expect(matchesDirectorySearch(family, text)).toBe(true);
    }
    expect(matchesDirectorySearch(family, "999")).toBe(false);
    expect(householdShown(family)).toBe("some");
    expect(householdShown({ people: [person(12, { isChild: true })] })).toBe("none");
  });
});

describe("importing a list", () => {
  const file = (text: string | Uint8Array<ArrayBuffer>, name = "list.csv") => new File([text], name);

  test("offers the new households, leaves out known ones and sends the file once", async () => {
    api.on("POST /directory/import/preview", () => ({
      problems: [],
      ignoredColumns: [],
      households: [2, 4].map((line) => ({
        line,
        city: "",
        people: [{ nameZh: "王约翰", nameEn: "", isChild: false, isShown: false, phone: "", email: "" }],
        sameAs: line === 4 ? ["陈大卫"] : []
      }))
    }));
    api.on("POST /directory/import", () => ({ householdCount: 1, personCount: 1 }));
    const list = api.runController(useDirectoryImport);
    list.open();
    await list.choose(file("中文名\n王约翰"));
    await api.settle();
    expect(list.chosen.value).toEqual([2]);
    list.run();
    list.run();
    await api.settle();
    const imports = api.sent.filter(({ path }) => path === "/directory/import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.body).toMatchObject({ csv: "中文名\n王约翰", skipLines: [4] });
    expect(list.dialog.value).toBe(false);
  });

  test("asks for the file again when it was already added with another choice", async () => {
    api.on("POST /directory/import/preview", () => ({
      problems: [],
      ignoredColumns: [],
      households: [{ line: 2, city: "", people: [], sameAs: [] }]
    }));
    api.on("POST /directory/import", () => {
      throw new FailedAnswer(409, "idempotency_conflict", "refresh");
    });
    const list = api.runController(useDirectoryImport);
    list.open();
    await list.choose(file("中文名\n王约翰"));
    await api.settle();
    list.run();
    await api.settle();
    expect(list.preview.value).toBeNull();
    expect(list.errorMessage.value).toContain(useI18n().t("directory.importRepeated"));
    expect(list.dialog.value).toBe(true);
  });

  test("refuses the workbook itself and reads what older Excel writes", async () => {
    const list = api.runController(useDirectoryImport);
    list.open();
    await list.choose(file(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]), "list.xlsx"));
    expect(list.errorMessage.value).not.toBe("");
    expect(api.sent.some(({ path }) => path === "/directory/import/preview")).toBe(false);

    await list.choose(file(""));
    const empty = list.errorMessage.value;
    await list.choose(file("名".repeat(800_000)));
    expect(list.errorMessage.value).not.toBe(empty);

    const gb = new Uint8Array([0xd6, 0xd0, 0xce, 0xc4]);
    expect(readListText(gb.buffer, "zh-Hans")).toBe("中文");
    expect(readListText(gb.buffer, "en")).toBeNull();
    expect(readListText(new TextEncoder().encode("中文").buffer as ArrayBuffer, "en")).toBe("中文");
  });

  test("gives a template with the headings the backend reads", () => {
    const headings = directoryTemplate("zh-Hans").trim().split(",");
    expect(headings).toHaveLength(Object.keys(directoryImportHeadings).length);
    expect(headings).toContain("在 App 显示");
  });
});
