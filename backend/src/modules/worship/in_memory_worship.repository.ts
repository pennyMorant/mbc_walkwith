import type { WorshipSchedule } from "@mbc/api-contracts";

import type { AuditLogWriter } from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  WorshipAudit,
  WorshipRepository,
  WorshipScheduleContent,
  WorshipServiceRecord
} from "./worship.repository.js";

export class InMemoryWorshipRepository implements WorshipRepository {
  private schedule: WorshipSchedule | null = null;
  private readonly services = new Map<string, WorshipServiceRecord>();

  constructor(private readonly audit: AuditLogWriter) {}

  async getSchedule() {
    return this.schedule;
  }

  saveSchedule(
    content: WorshipScheduleContent,
    expectedRevision: number,
    clearFrom: string | null,
    audit: WorshipAudit<WorshipSchedule>
  ): Promise<WorshipSchedule | null> {
    const before = this.schedule;
    const restoreServices = rememberEntries(this.services, () => true);
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        if ((before?.revision ?? 0) !== expectedRevision) return null;
        const after = {
          ...content,
          revision: expectedRevision + 1,
          updatedAt: new Date().toISOString()
        };
        this.schedule = after;
        for (const date of [...this.services.keys()]) {
          if (clearFrom && date >= clearFrom) this.services.delete(date);
        }
        await writer.record(audit(before, after));
        return after;
      },
      () => {
        this.schedule = before;
        restoreServices();
      }
    );
  }

  async findServices(dates: string[]) {
    return dates.flatMap((date) => this.services.get(date) ?? []);
  }

  async listWatchable(upTo: string, limit: number) {
    return this.latestFirst()
      .filter(
        (service) => service.date <= upTo && service.youtubeVideoId
      )
      .slice(0, limit);
  }

  async findByVideo(youtubeVideoId: string) {
    return (
      this.latestFirst().find(
        (service) => service.youtubeVideoId === youtubeVideoId
      ) ?? null
    );
  }

  saveVideo(
    date: string,
    youtubeVideoId: string | null,
    expectedRevision: number,
    audit: WorshipAudit<WorshipServiceRecord>
  ): Promise<WorshipServiceRecord | null> {
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const before = this.services.get(date) ?? null;
        if ((before?.revision ?? 0) !== expectedRevision) return null;
        const after = { date, youtubeVideoId, revision: expectedRevision + 1 };
        this.services.set(date, after);
        await writer.record(audit(before, after));
        return after;
      },
      rememberEntries(this.services, (_, key) => key === date)
    );
  }

  private latestFirst() {
    return [...this.services.values()].sort((left, right) =>
      right.date.localeCompare(left.date)
    );
  }
}
