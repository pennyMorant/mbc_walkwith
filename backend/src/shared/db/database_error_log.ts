import { DatabaseError } from "pg";

/**
 * What the error log keeps of an error Postgres raised: which rule of which
 * table refused, never the value. A row's values stand in the driver's
 * `detail` and `where`, and for a value of the wrong form (class 22) in the
 * message as well. Any other error is logged as it is.
 */
export function loggableError(error: unknown): unknown {
  if (!(error instanceof DatabaseError)) {
    return error;
  }
  const quotesValue = error.code?.startsWith("22") ?? true;
  return {
    type: "DatabaseError",
    code: error.code,
    ...(quotesValue ? {} : { message: error.message }),
    schema: error.schema,
    table: error.table,
    column: error.column,
    constraint: error.constraint,
    routine: error.routine,
    // The statement's parameter, which names the column when Postgres
    // cannot.
    parameter: /\$\d+/.exec(error.where ?? "")?.[0],
    stack: error.stack?.slice(error.stack.indexOf("\n    at ") + 1)
  };
}
