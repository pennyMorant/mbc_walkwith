import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const created = [];

// Removes the directories temporaryTree made; each test file runs it in
// afterEach.
export function removeTemporaryTrees() {
  for (const directory of created.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
}

// A temporary directory holding files (path -> text) relative to it.
export function temporaryTree(prefix, files = {}) {
  const root = mkdtempSync(path.join(tmpdir(), `${prefix}-`));
  created.push(root);
  writeTree(root, files);
  return root;
}

export function writeTree(root, files) {
  for (const [file, text] of Object.entries(files)) {
    const fullPath = path.join(root, file);
    mkdirSync(path.dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, text);
  }
}
