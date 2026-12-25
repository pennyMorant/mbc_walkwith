import {
  givingFundListQuerySchema,
  givingFundUpdateRequestSchema,
  givingFundUpsertRequestSchema,
  givingStatementGenerateRequestSchema,
  givingStatementListQuerySchema,
  givingReconciliationQuerySchema,
  givingTransactionExportQuerySchema,
  givingTransactionListQuerySchema,
  givingTransactionReviewRequestSchema,
  paymentProviderEventListQuerySchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { appError } from "../../../shared/http/app-error.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import type { GivingService } from "../../giving/giving.service.js";
import { givingReadAuditFilters } from "../../giving/giving_audit.js";
import { givingTransactionNotFound } from "../../giving/giving_errors.js";
import { toGivingStatementView } from "../../giving/giving_statement_projection.js";
import {
  fundParamsSchema,
  statementParamsSchema,
  transactionParamsSchema,
  yearParamsSchema
} from "./admin_giving_route_schemas.js";

type AdminPreHandler = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/**
 * Admin giving routes. Changes are audited by the service
 * in their transaction; reads and exports are audited here before the answer,
 * so a failed audit returns no data. Those rows hold no amounts: who read what
 * is in the filters and the record's id.
 */
export async function registerAdminGivingRoutes(
  app: FastifyInstance,
  service: GivingService,
  auditService: AuditService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/giving/funds",
    { preHandler: permissionPreHandler("giving:read") },
    async (request) => {
      const query = parseRequest(givingFundListQuerySchema, request.query);
      const funds = await service.listFunds(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.funds.list",
        resourceType: "giving_fund",
        resourceId: "list",
        afterJson: {
          ...givingReadAuditFilters(query),
          count: funds.length
        }
      });
      return ok({ items: funds });
    }
  );

  app.post(
    "/v1/admin/giving/funds",
    { preHandler: permissionPreHandler("giving:manage") },
    async (request) => {
      const body = parseRequest(givingFundUpsertRequestSchema, request.body);
      // Audited in the fund's transaction.
      return ok(await service.createFund(request.adminUser?.id ?? null, body));
    }
  );

  app.patch(
    "/v1/admin/giving/funds/:fundId",
    { preHandler: permissionPreHandler("giving:manage") },
    async (request) => {
      const params = parseRequest(fundParamsSchema, request.params);
      const body = parseRequest(givingFundUpdateRequestSchema, request.body);
      // Audited in the fund's transaction.
      return ok(
        await service.updateFund(
          request.adminUser?.id ?? null,
          params.fundId,
          body
        )
      );
    }
  );

  app.get(
    "/v1/admin/giving/provider-events",
    { preHandler: permissionPreHandler("giving:read") },
    async (request) => {
      const query = parseRequest(paymentProviderEventListQuerySchema, request.query);
      const page = await service.listProviderEvents(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.provider_events.list",
        resourceType: "payment_provider_event",
        resourceId: "list",
        afterJson: {
          ...givingReadAuditFilters(query),
          count: page.items.length
        }
      });
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/admin/giving/reconciliation",
    { preHandler: permissionPreHandler("giving:read") },
    async (request) => {
      const query = parseRequest(givingReconciliationQuerySchema, request.query);
      const summary = await service.summarizeReconciliation(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.reconciliation.view",
        resourceType: "giving_reconciliation",
        resourceId: `${summary.provider ?? "all"}:${summary.year}`,
        afterJson: givingReadAuditFilters(query)
      });
      return ok(summary);
    }
  );

  app.get(
    "/v1/admin/giving/transactions",
    { preHandler: permissionPreHandler("giving:read") },
    async (request) => {
      const query = parseRequest(givingTransactionListQuerySchema, request.query);
      const response = await service.listTransactions(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.transactions.list",
        resourceType: "giving_transaction",
        resourceId: "list",
        afterJson: {
          ...givingReadAuditFilters(query),
          count: response.items.length
        }
      });
      return ok(response, listMeta(query.limit, response.nextCursor));
    }
  );

  app.get(
    "/v1/admin/giving/transactions/:transactionId",
    { preHandler: permissionPreHandler("giving:read") },
    async (request) => {
      const params = parseRequest(transactionParamsSchema, request.params);
      const transaction = await service.getTransactionById(
        params.transactionId
      );
      if (!transaction) {
        throw givingTransactionNotFound(params.transactionId);
      }
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.transaction.view",
        resourceType: "giving_transaction",
        resourceId: transaction.id,
        afterJson: {
          category: transaction.category,
          status: transaction.status,
          givenAt: transaction.givenAt
        }
      });
      return ok(transaction);
    }
  );

  app.post(
    "/v1/admin/giving/transactions/:transactionId/review",
    { preHandler: permissionPreHandler("giving:manage") },
    async (request) => {
      const params = parseRequest(transactionParamsSchema, request.params);
      const body = parseRequest(
        givingTransactionReviewRequestSchema,
        request.body
      );
      // Audited in the review's transaction.
      return ok(
        await service.reviewTransaction(
          request.adminUser!,
          params.transactionId,
          body.reviewKey
        )
      );
    }
  );

  app.get(
    "/v1/admin/giving/statements",
    { preHandler: permissionPreHandler("giving:read") },
    async (request) => {
      const query = parseRequest(givingStatementListQuerySchema, request.query);
      const page = await service.listStatements(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.statements.list",
        resourceType: "giving_statement",
        resourceId: "list",
        afterJson: {
          ...givingReadAuditFilters(query),
          count: page.items.length
        }
      });
      return ok(
        {
          items: page.items.map(toGivingStatementView),
          nextCursor: page.nextCursor
        },
        listMeta(query.limit, page.nextCursor)
      );
    }
  );

  app.get(
    "/v1/admin/giving/statements/:statementId",
    { preHandler: permissionPreHandler("giving:read") },
    async (request) => {
      const params = parseRequest(statementParamsSchema, request.params);
      const statement = await service.getStatementById(params.statementId);
      if (!statement) {
        throw appError({
          code: "statement_not_ready",
          category: "not_found",
          sourceLayer: "feature",
          statusCode: 404,
          message: "Giving statement is not ready.",
          recoverable: true,
          retryable: false,
          evidence: { statementId: params.statementId },
          nextAction: "refresh"
        });
      }
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.statement.view",
        resourceType: "giving_statement",
        resourceId: statement.id,
        afterJson: {
          taxYear: statement.taxYear,
          status: statement.status,
          hasPdfObjectKey: Boolean(statement.pdfObjectKey)
        }
      });
      return ok(toGivingStatementView(statement));
    }
  );

  app.get(
    "/v1/admin/giving/statements/:statementId/download",
    { preHandler: permissionPreHandler("giving:export") },
    async (request) => {
      const params = parseRequest(statementParamsSchema, request.params);
      const result = await service.exportStatementById(params.statementId);
      if (!result) {
        throw appError({
          code: "statement_not_ready",
          category: "not_found",
          sourceLayer: "feature",
          statusCode: 404,
          message: "Giving statement is not ready.",
          recoverable: true,
          retryable: false,
          evidence: { statementId: params.statementId },
          nextAction: "refresh"
        });
      }
      const filename = `giving-statement-${result.statement.taxYear}-${result.statement.id}.csv`;
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.statement.download",
        resourceType: "giving_statement",
        resourceId: result.statement.id,
        // The donor as the statement's member id, never the name or email.
        afterJson: {
          taxYear: result.statement.taxYear,
          userId: result.statement.userId,
          hasDonorEmail: Boolean(result.statement.donorEmail),
          filename,
          byteLength: Buffer.byteLength(result.csv, "utf8")
        }
      });
      return ok({
        filename,
        contentType: "text/csv",
        csv: result.csv,
        pdfBase64: result.pdfBase64
      });
    }
  );

  app.post(
    "/v1/admin/giving/statements/:year/generate",
    { preHandler: permissionPreHandler("giving:export") },
    async (request) => {
      const params = parseRequest(yearParamsSchema, request.params);
      const body = parseRequest(givingStatementGenerateRequestSchema, request.body);
      // Audited in the statement's transaction.
      const statement = await service.generateStatement(
        request.adminUser?.id ?? null,
        params.year,
        body
      );
      return ok(toGivingStatementView(statement));
    }
  );

  app.get(
    "/v1/admin/giving/export",
    { preHandler: permissionPreHandler("giving:export") },
    async (request) => {
      const query = parseRequest(
        givingTransactionExportQuerySchema,
        request.query
      );
      const csv = await service.exportTransactionsCsv(query);
      const filename = `giving-${query.year ?? "all"}.csv`;
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "giving.transactions.export",
        resourceType: "giving_transaction",
        resourceId: "export",
        afterJson: {
          ...givingReadAuditFilters(query),
          filename,
          byteLength: Buffer.byteLength(csv, "utf8")
        }
      });
      return ok({
        filename,
        contentType: "text/csv",
        csv
      });
    }
  );
}
