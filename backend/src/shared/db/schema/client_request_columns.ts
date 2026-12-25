import { text, uuid } from "drizzle-orm/pg-core";

/**
 * The form submission that created the row, for a table whose rows only a
 * keyed create makes: its id, and the hash of what it asked for. A retry
 * finds the row by the id, and the same id with other details is refused.
 * The table adds the unique index, scoped to the parent the create belongs
 * to.
 */
export const clientRequestColumns = () => ({
  clientRequestId: uuid("client_request_id").notNull(),
  clientRequestHash: text("client_request_hash").notNull()
});
