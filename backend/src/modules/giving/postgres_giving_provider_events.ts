import type {
  PaymentProviderEvent,
  PaymentProviderEventListQuery
} from "@mbc/api-contracts";
import { and, desc, eq, notInArray } from "drizzle-orm";

import type { AppDbOrTransaction } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { paymentProviderEvents } from "../../shared/db/schema/giving.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  PaymentProviderEventInput,
  PaymentProviderEventUpdateInput
} from "./giving.repository.js";
import { paymentProviderEventFromRow } from "./postgres_giving_mappers.js";
import { providerEventWhere } from "./postgres_giving_queries.js";

export class PostgresGivingProviderEvents {
  constructor(private readonly db: AppDbOrTransaction) {}

  async record(input: PaymentProviderEventInput) {
    const inserted = await this.db
      .insert(paymentProviderEvents)
      .values({
        provider: input.provider,
        providerEventId: input.providerEventId,
        eventType: input.eventType,
        payload: input.payload,
        status: "received"
      })
      .onConflictDoNothing({
        target: [
          paymentProviderEvents.provider,
          paymentProviderEvents.providerEventId
        ]
      })
      .returning({ id: paymentProviderEvents.id });
    if (inserted.length > 0) {
      return { duplicate: false };
    }
    const [existing] = await this.db
      .select({ status: paymentProviderEvents.status })
      .from(paymentProviderEvents)
      .where(
        and(
          eq(paymentProviderEvents.provider, input.provider),
          eq(paymentProviderEvents.providerEventId, input.providerEventId)
        )
      )
      .for("update");
    if (!existing) {
      return { duplicate: true };
    }
    return { duplicate: true, status: existing.status };
  }

  // A failed delivery never replaces the result of another delivery of the
  // same event that finished first.
  async mark(
    provider: string,
    providerEventId: string,
    input: PaymentProviderEventUpdateInput
  ): Promise<void> {
    await this.db
      .update(paymentProviderEvents)
      .set({
        status: input.status,
        errorMessage: input.errorMessage ?? null,
        processedAt: new Date()
      })
      .where(
        and(
          eq(paymentProviderEvents.provider, provider),
          eq(paymentProviderEvents.providerEventId, providerEventId),
          input.status === "failed"
            ? notInArray(paymentProviderEvents.status, ["processed", "ignored"])
            : undefined
        )
      );
  }

  async list(
    query: PaymentProviderEventListQuery
  ): Promise<ListPage<PaymentProviderEvent>> {
    const rows = await this.db
      .select()
      .from(paymentProviderEvents)
      .where(
        and(
          providerEventWhere(query),
          afterListCursor(
            paymentProviderEvents.receivedAt,
            paymentProviderEvents.id,
            query.cursor ? decodeListCursor(query.cursor) : null
          )
        )
      )
      .orderBy(
        desc(paymentProviderEvents.receivedAt),
        desc(paymentProviderEvents.id)
      )
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.receivedAt, id: row.id }),
      paymentProviderEventFromRow
    );
  }
}
