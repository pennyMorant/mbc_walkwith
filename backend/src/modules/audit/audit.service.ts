import type { AdminRole, AuditLogListQuery } from "@mbc/api-contracts";

import { auditLogForRole } from "./audit_detail_access.js";
import type {
  AuditLogInput,
  AuditLogPage,
  AuditRepository
} from "./audit.repository.js";

export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  record(input: AuditLogInput) {
    return this.repository.record(input);
  }

  /** A page of rows, each with the detail an admin of the role may read. */
  async list(query: AuditLogListQuery, role: AdminRole): Promise<AuditLogPage> {
    const page = await this.repository.list(query);
    return { ...page, logs: page.logs.map((log) => auditLogForRole(log, role)) };
  }

  listAiRecords() {
    return this.repository.listAiRecords();
  }
}
