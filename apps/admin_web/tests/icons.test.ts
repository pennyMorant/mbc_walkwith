import { expect, test } from "bun:test";
import { Glob } from "bun";

import { bundledIcons } from "../src/plugins/icons";

const root = `${import.meta.dir}/../../..`;

async function iconNames(directory: string) {
  const names = new Set<string>();
  for await (const file of new Glob("**/*.{ts,vue}").scan(`${root}/${directory}`)) {
    const text = await Bun.file(`${root}/${directory}/${file}`).text();
    for (const [name] of text.matchAll(/mdi-[a-z0-9-]+/g)) names.add(name);
  }
  return [...names];
}

// One that is missing works, and quietly brings 400 kB with it.
test("bundles every icon the pages and the landing content name", async () => {
  const names = [
    ...(await iconNames("apps/admin_web/src")),
    ...(await iconNames("backend/src/modules/settings/public_landing")),
    ...(await iconNames("backend/src/modules/public"))
  ];
  expect(names.length).toBeGreaterThan(100);
  expect(names.filter((name) => !bundledIcons[name])).toEqual([]);
});
