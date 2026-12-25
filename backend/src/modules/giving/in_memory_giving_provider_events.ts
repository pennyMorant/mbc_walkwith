import type {
  PaymentProviderEvent,
  PaymentProviderEventListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  PaymentProviderEventInput,
  PaymentProviderEventUpdateInput
} from "./giving.repository.js";
import { providerEventKey } from "./giving_calculations.js";

type InMemoryProviderEvent = PaymentProviderEventInput & {
  id: string;
  status: "received" | "processed" | "ignored" | "failed";
  errorMessage: string | null;
  receivedAt: string;
  processedAt: string | null;
};

export class InMemoryGivingProviderEvents {
  private providerEvents = new Map<string, InMemoryProviderEvent>();

  snapshot(): Map<string, InMemoryProviderEvent> {
    return new Map(
      [...this.providerEvents.entries()].map(([key, value]) => [
        key,
        { ...value, payload: { ...value.payload } }
      ])
    );
  }

  restore(snapshot: Map<string, InMemoryProviderEvent>) {
    this.providerEvents = snapshot;
  }

  async record(input: PaymentProviderEventInput) {
    const key = providerEventKey(input.provider, input.providerEventId);
    const existing = this.providerEvents.get(key);
    if (existing) {
      return { duplicate: true, status: existing.status };
    }
    this.providerEvents.set(key, {
      id: randomUUID(),
      ...input,
      status: "received",
      errorMessage: null,
      receivedAt: new Date().toISOString(),
      processedAt: null
    });
    return { duplicate: false };
  }

  // A failed delivery never replaces the result of another delivery of the
  // same event that finished first.
  async mark(
    provider: string,
    providerEventId: string,
    input: PaymentProviderEventUpdateInput
  ): Promise<void> {
    const key = providerEventKey(provider, providerEventId);
    const existing = this.providerEvents.get(key);
    const finished =
      existing?.status === "processed" || existing?.status === "ignored";
    if (existing && !(input.status === "failed" && finished)) {
      this.providerEvents.set(key, {
        ...existing,
        status: input.status,
        errorMessage: input.errorMessage ?? null,
        processedAt: new Date().toISOString()
      });
    }
  }

  async list(
    query: PaymentProviderEventListQuery
  ): Promise<ListPage<PaymentProviderEvent>> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    const events = [...this.providerEvents.values()].filter((event) => {
      if (query.provider && event.provider !== query.provider) {
        return false;
      }
      if (query.status && event.status !== query.status) {
        return false;
      }
      if (normalizedQuery) {
        return [
          event.provider,
          event.providerEventId,
          event.eventType,
          event.status,
          event.errorMessage ?? ""
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      }
      return true;
    });
    const page = pageAfterListCursor(
      events,
      (event) => ({ at: event.receivedAt, id: event.id }),
      query
    );
    return {
      ...page,
      items: page.items.map((event) => ({
        id: event.id,
        provider: event.provider,
        providerEventId: event.providerEventId,
        eventType: event.eventType,
        status: event.status,
        errorMessage: event.errorMessage,
        receivedAt: event.receivedAt,
        processedAt: event.processedAt
      }))
    };
  }
}
