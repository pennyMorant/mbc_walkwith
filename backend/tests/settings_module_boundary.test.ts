import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const modules = fileURLToPath(new URL("../src/modules/", import.meta.url));

describe("settings and public modules", () => {
  // The public site reads settings. Settings own the definition of every
  // setting they store, the landing sections' too, and know no reader.
  it("depend on each other in one direction", async () => {
    const files = (
      await readdir(join(modules, "settings"), { recursive: true })
    ).filter((name) => name.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const source = await readFile(join(modules, "settings", name), "utf8");
      expect(source, name).not.toMatch(/from "[./]+\/public\//);
    }
  });
});
