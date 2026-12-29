import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { openApiDocument } from "./openapi.js";
import { referenceFiles } from "./reference.js";

// `bun run generate` writes the files made from the contracts;
// `bun run check` says which are out of date and writes nothing.
const root = join(fileURLToPath(import.meta.url), "../..");
const textOf = (name: string) =>
  readFile(join(root, name), "utf8").catch(() => null);
const { version } = JSON.parse((await textOf("package.json"))!) as {
  version: string;
};
const document = openApiDocument(version);
const files: Record<string, string> = {
  "openapi.json": `${JSON.stringify(document, null, 2)}\n`,
  ...Object.fromEntries(
    Object.entries(referenceFiles(document)).map(([name, text]) => [
      `reference/${name}`,
      text
    ])
  )
};
const present = (await readdir(join(root, "reference")).catch(() => [])).map(
  (name) => `reference/${name}`
);

if (process.argv.includes("--check")) {
  const wrong = present.filter((name) => !(name in files));
  for (const [name, text] of Object.entries(files)) {
    if ((await textOf(name)) !== text) wrong.push(name);
  }
  if (wrong.length > 0) {
    console.error(
      `App SDK files are out of date: ${wrong.join(", ")}\nRun: cd packages/app_sdk && bun run generate`
    );
    process.exit(1);
  }
  console.log(`App SDK ok: ${Object.keys(files).length} files match the contracts.`);
} else {
  await mkdir(join(root, "reference"), { recursive: true });
  for (const name of present) if (!(name in files)) await rm(join(root, name));
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(root, name), text);
  }
  console.log(`Wrote ${Object.keys(files).length} App SDK files.`);
}
