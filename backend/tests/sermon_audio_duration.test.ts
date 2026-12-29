import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { audioDurationSeconds } from "../src/modules/sermons/sermon_audio_duration.js";

const reader = resolve("src/modules/sermons/sermon_audio_duration.ts");
const folder = mkdtempSync(join(tmpdir(), "sermon-duration-"));

afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** Silence: 8 kHz, one channel, 8 bits. */
function wav(seconds: number) {
  const samples = 8_000 * seconds;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8_000, 24);
  header.writeUInt32LE(8_000, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples, 40);
  return Buffer.concat([header, Buffer.alloc(samples, 128)]);
}

describe("the length of a sermon's audio", () => {
  it("is read from the file", async () => {
    expect(await audioDurationSeconds(wav(65), "audio/wav")).toBe(65);
  });

  it("is 0 for a file that does not tell, which is logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await audioDurationSeconds(Buffer.from("no audio"), "audio/mpeg")).toBe(0);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  // The server runs a packed program, where the library once failed.
  it("is read in the packed program too", () => {
    const entry = join(folder, "entry.ts");
    const audio = join(folder, "sermon.wav");
    writeFileSync(audio, wav(65));
    writeFileSync(
      entry,
      `import { readFileSync } from "node:fs";
import { audioDurationSeconds } from ${JSON.stringify(reader)};
console.log(await audioDurationSeconds(readFileSync(${JSON.stringify(audio)}), "audio/wav"));`
    );
    execFileSync("bun", ["build", entry, "--target=bun", "--outdir", join(folder, "out")]);
    const told = execFileSync("bun", [join(folder, "out", "entry.js")], { encoding: "utf8" });
    expect(told.trim()).toBe("65");
  }, 60_000);
});
