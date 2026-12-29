/**
 * What following someone up shares between newcomers and care: one day to
 * contact them next, and a note on each contact, saved with the rest.
 */

/** The day of a next contact, for a date field; empty when there is none. */
export function contactDayInput(value: string | null) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The moment stored for a day: its noon, the same day in nearby time zones.
 * Null for an empty field; a cleared one holds null.
 */
export function contactDayMoment(day: string | null) {
  if (!day) return null;
  const date = new Date(`${day}T12:00`);
  return !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

/** Whether the next contact is today or was before. */
export function contactIsDue(value: string | null, now = new Date()) {
  const day = contactDayInput(value);
  return day !== "" && day <= contactDayInput(now.toISOString());
}

/** The fields of `next` that differ from `saved`; null when none does. */
export function changedFields<T extends object>(
  next: T,
  saved: T
): Partial<T> | null {
  const changed = Object.entries(next).filter(
    ([key, value]) => value !== saved[key as keyof T]
  );
  return changed.length > 0 ? (Object.fromEntries(changed) as Partial<T>) : null;
}

/**
 * Saves a contact and the edited record with one press. The note goes first:
 * it moves a new record on and clears a next contact that was due, and what
 * the admin chose then stands. `onNoteAdded` empties the note, so pressing
 * again after a failed update does not send it twice. Null when only the
 * note was sent and the record could not be read back.
 */
export async function saveContact<Saved>(steps: {
  addNote: (() => Promise<unknown>) | null;
  onNoteAdded: () => void;
  update: (() => Promise<Saved>) | null;
  read: () => Promise<Saved>;
}): Promise<Saved | null> {
  if (steps.addNote) {
    await steps.addNote();
    steps.onNoteAdded();
  }
  return steps.update ? steps.update() : steps.read().catch(() => null);
}

/**
 * The note being written. `clientRequestId` names it: it stays while the
 * admin retries a failed or unanswered save, so the backend adds it once.
 */
export type ContactNoteForm = { clientRequestId: string; note: string };

export function createContactNoteForm(): ContactNoteForm {
  return { clientRequestId: crypto.randomUUID(), note: "" };
}
