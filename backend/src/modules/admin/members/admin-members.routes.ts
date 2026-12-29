import {
  memberApprovalRequestSchema,
  memberCreateRequestSchema,
  memberListQuerySchema,
  memberUpdateRequestSchema,
  type AdminPermission,
  type MemberProfile
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import { memberNotFound } from "../../members/member-errors.js";
import type { MemberService } from "../../members/member.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

export async function registerAdminMemberRoutes(
  app: FastifyInstance,
  service: MemberService,
  auditService: AuditService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/members",
    { preHandler: permissionPreHandler("users:read") },
    async (request) => {
      const query = parseRequest(memberListQuerySchema, request.query);
      const page = await service.list(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "member.list",
        resourceType: "member",
        resourceId: "list",
        afterJson: memberListAuditSnapshot(query, page.items.length)
      });
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  // Apart from the member list: approving takes no right to read or change
  // the members' details.
  app.get(
    "/v1/admin/member-approvals",
    { preHandler: permissionPreHandler("members:approve") },
    async () => ok({ items: await service.listPending() })
  );

  app.post(
    "/v1/admin/member-approvals/:memberId",
    { preHandler: permissionPreHandler("members:approve") },
    async (request) => {
      const { memberId } = parseRequest(memberParamsSchema, request.params);
      const { decision } = parseRequest(
        memberApprovalRequestSchema,
        request.body
      );
      return ok(
        await service.review(memberId, decision, request.adminUser?.id ?? null)
      );
    }
  );

  app.get(
    "/v1/admin/members/:memberId",
    { preHandler: permissionPreHandler("users:read") },
    async (request) => {
      const params = parseRequest(memberParamsSchema, request.params);
      const member = await service.getById(params.memberId);
      if (!member) {
        throw memberNotFound(params.memberId);
      }
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "member.view",
        resourceType: "member",
        resourceId: member.id,
        afterJson: memberViewAuditSnapshot(member)
      });
      return ok(member);
    }
  );

  // The service audits a create or update in its transaction.
  app.post(
    "/v1/admin/members",
    { preHandler: permissionPreHandler("users:manage") },
    async (request) => {
      const body = parseRequest(memberCreateRequestSchema, request.body);
      return ok(
        await service.createForAdmin(body, request.adminUser?.id ?? null)
      );
    }
  );

  app.patch(
    "/v1/admin/members/:memberId",
    { preHandler: permissionPreHandler("users:manage") },
    async (request) => {
      const params = parseRequest(memberParamsSchema, request.params);
      const body = parseRequest(memberUpdateRequestSchema, request.body);
      const member = await service.updateForAdmin(
        params.memberId,
        body,
        request.adminUser?.id ?? null
      );
      if (!member) {
        throw memberNotFound(params.memberId);
      }
      return ok(member);
    }
  );
}

const memberParamsSchema = z.object({
  memberId: z.string().uuid()
});

function memberListAuditSnapshot(
  query: z.infer<typeof memberListQuerySchema>,
  count: number
) {
  return {
    status: query.status ?? null,
    hasFellowshipGroupId: Boolean(query.fellowshipGroupId),
    hasQuery: Boolean(query.query),
    queryLength: query.query?.length ?? 0,
    limit: query.limit,
    count
  };
}

function memberViewAuditSnapshot(member: MemberProfile) {
  return {
    id: member.id,
    status: member.status,
    roles: member.roles,
    hasPhone: Boolean(member.phone),
    hasAddress: Boolean(member.address),
    hasEmergencyContact: Boolean(
      member.emergencyContactName || member.emergencyContactPhone
    )
  };
}
