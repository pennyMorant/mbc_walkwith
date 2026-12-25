import { z } from "zod";

/** The most people a course, group or event can be set to take. */
export const maxCapacity = 100_000;

export const capacityInputSchema = z.number().int().positive().max(maxCapacity);
