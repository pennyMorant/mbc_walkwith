// PostgreSQL's codes for a value no column of the type can hold: text that is
// no uuid, a number beyond the column, a NUL character.
const invalidInputCodes = new Set(["22P02", "22003", "22021"]);

/**
 * Whether the database refused a value for what it is. Such a value came
 * with the request: an id typed by hand, a number too large to store.
 */
export function isInvalidDatabaseInput(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    invalidInputCodes.has(error.code)
  );
}

/** Whether lookup finds a record; an id no record can have finds none. */
export async function recordExists(
  lookup: Promise<unknown | null>
): Promise<boolean> {
  try {
    return (await lookup) !== null;
  } catch (error) {
    if (isInvalidDatabaseInput(error)) {
      return false;
    }
    throw error;
  }
}
