import { z } from "zod";

/** The largest priority the database column holds. */
export const maxSortValue = 2_147_483_647;

export const sortValueSchema = z
  .number()
  .int()
  .min(0)
  .max(maxSortValue)
  .default(0);

export type SortValue = z.infer<typeof sortValueSchema>;
