import { randomUUID } from "node:crypto";
import {
  bibleVerseNoteListResponseSchema,
  bibleVerseNoteSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { idempotencyConflict } from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

const url = "/v1/bible/verse-notes";
const guest = (name: string) => ({ "x-external-user-id": `ext_${name}_reader` });

async function harness() {
  const { app, close } = await buildTestApp();
  const send = (
    clientRequestId: string | null,
    headers: Record<string, string>,
    content = "Synthetic reflection."
  ) =>
    app.inject({
      method: "POST",
      url,
      headers,
      payload: {
        ...(clientRequestId ? { clientRequestId } : {}),
        verseId: "rom.8.28",
        bookId: "rom",
        chapter: 8,
        verse: 28,
        content,
        externalDisplayName: "Synthetic Guest"
      }
    });
  const created = async (...input: Parameters<typeof send>) => {
    const response = await send(...input);
    expect(response.statusCode).toBe(200);
    return expectResponseData(response, bibleVerseNoteSchema, "verse note");
  };
  const listed = async () =>
    expectResponseData(
      await app.inject({ method: "GET", url: `${url}?verseId=rom.8.28` }),
      bibleVerseNoteListResponseSchema,
      "verse notes"
    ).items;
  return { app, close, send, created, listed };
}

/**
 * A verse note names its submission with clientRequestId, unique for its
 * author. Sent again (a retry after a lost answer), it makes nothing more
 * and gets the first answer; the same id with another note is refused.
 */
describe("verse note submission ids", () => {
  it("answers a guest's retry with the first note, as first sent", async () => {
    const { app, close, created, listed } = await harness();
    const id = randomUUID();
    const first = await created(id, guest("retry"));
    expect(await created(id, guest("retry"))).toEqual(first);
    expect(await listed()).toHaveLength(1);

    const edited = await app.inject({
      method: "PATCH",
      url: `${url}/${first.id}`,
      headers: guest("retry"),
      payload: { content: "Edited since." }
    });
    expect(edited.statusCode).toBe(200);
    const { accessToken } = await login(app);
    const hidden = await app.inject({
      method: "PATCH",
      url: `/v1/admin/bible/verse-notes/${first.id}/hide`,
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { hiddenReason: "Synthetic reason." }
    });
    expect(hidden.statusCode).toBe(200);
    expect(await created(id, guest("retry"))).toEqual(first);
    expect(await listed()).toEqual([]);
    await close();
  });

  it("tells a retry when the author has since deleted the note", async () => {
    const { app, close, send, created, listed } = await harness();
    const id = randomUUID();
    const first = await created(id, guest("deleted"));
    const deleted = await app.inject({
      method: "DELETE",
      url: `${url}/${first.id}`,
      headers: guest("deleted")
    });
    expect(deleted.statusCode).toBe(200);
    const retry = await send(id, guest("deleted"));
    expect(retry.statusCode).toBe(404);
    expect(retry.json().error.code).toBe("bible_verse_note_not_found");
    expect((await send(id, guest("deleted"), "Another.")).statusCode).toBe(409);
    expect(await listed()).toEqual([]);
    const next = await created(randomUUID(), guest("deleted"));
    expect((await listed()).map((note) => note.id)).toEqual([next.id]);
    await close();
  });

  it("lets a guest rename a note, and answers a retry with the first name", async () => {
    const { app, close, created, listed } = await harness();
    const rename = (
      noteId: string,
      headers: Record<string, string>,
      externalDisplayName: string
    ) =>
      app.inject({
        method: "PATCH",
        url: `${url}/${noteId}`,
        headers,
        payload: { content: "Edited.", externalDisplayName }
      });
    const id = randomUUID();
    const first = await created(id, guest("rename"));
    expect((await rename(first.id, guest("rename"), "New Name")).json().data)
      .toMatchObject({ content: "Edited.", authorDisplayName: "New Name" });
    // A blank name keeps the one the note has.
    await rename(first.id, guest("rename"), "  ");
    expect(await listed()).toMatchObject([{ authorDisplayName: "New Name" }]);
    expect((await rename(first.id, guest("rename"), "n".repeat(81))).statusCode)
      .toBe(400);
    expect(await created(id, guest("rename"))).toEqual(first);

    const member = await loginMember(app, {
      email: "note-rename@example.com",
      displayName: "Note Member"
    });
    const headers = { authorization: `Bearer ${member.accessToken}` };
    const own = await created(randomUUID(), headers);
    expect((await rename(own.id, headers, "Not Mine")).json().data)
      .toMatchObject({ content: "Edited.", authorDisplayName: "Note Member" });
    await close();
  });

  it("refuses the id with another note, naming none, and needs an id", async () => {
    const { close, send, created, listed } = await harness();
    const id = randomUUID();
    const first = await created(id, guest("conflict"));
    const conflict = await send(id, guest("conflict"), "Another note.");
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().error).toMatchObject(idempotencyConflict({}));
    expect(JSON.stringify(conflict.json())).not.toContain(first.id);
    expect((await send(null, guest("conflict"))).statusCode).toBe(400);
    expect((await listed()).map((note) => note.content)).toEqual([
      first.content
    ]);
    await close();
  });

  it("keeps the ids of each member and each guest apart", async () => {
    const { app, close, created, listed } = await harness();
    const member = await loginMember(app, {
      email: "note-retry@example.com",
      displayName: "Note Retry"
    });
    const headers = { authorization: `Bearer ${member.accessToken}` };
    const id = randomUUID();
    const mine = await created(id, headers);
    expect(await created(id, headers)).toEqual(mine);
    const others = [
      await created(id, guest("first")),
      await created(id, guest("second"))
    ];
    expect(new Set([mine, ...others].map((note) => note.id)).size).toBe(3);
    expect(await listed()).toHaveLength(3);
    await close();
  });
});
