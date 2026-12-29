import {
  type AdminPermission,
  eventRecapPublishRequestSchema,
  eventRecapSaveRequestSchema,
  eventRecapUnpublishRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type {
  EventRecapActor,
  EventRecapService
} from "../../event-recaps/event_recap.service.js";
import { roleHasPermission } from "../auth/admin-rbac.js";

type PermissionPreHandler = (
  permission: AdminPermission
) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

const paramsSchema = z.object({ postId: z.string() });

/** An event's recap. The service audits its changes. */
export async function registerAdminEventRecapRoutes(
  app: FastifyInstance,
  service: EventRecapService,
  permission: PermissionPreHandler
) {
  app.get(
    "/v1/admin/life-posts/:postId/recap",
    { preHandler: permission("life_posts:read") },
    async (request) => {
      const { postId } = parseRequest(paramsSchema, request.params);
      return ok({ recap: await service.getForEditor(postId) });
    }
  );

  app.put(
    "/v1/admin/life-posts/:postId/recap",
    { preHandler: permission("life_posts:update") },
    async (request) => {
      const { postId } = parseRequest(paramsSchema, request.params);
      const input = parseRequest(eventRecapSaveRequestSchema, request.body);
      return ok({ recap: await service.save(postId, input, actorOf(request)) });
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/recap/publish",
    { preHandler: permission("life_posts:publish") },
    async (request) => {
      const { postId } = parseRequest(paramsSchema, request.params);
      const input = parseRequest(eventRecapPublishRequestSchema, request.body);
      return ok({
        recap: await service.publish(postId, input, actorOf(request))
      });
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/recap/unpublish",
    { preHandler: permission("life_posts:publish") },
    async (request) => {
      const { postId } = parseRequest(paramsSchema, request.params);
      const { expectedRevision } = parseRequest(
        eventRecapUnpublishRequestSchema,
        request.body
      );
      return ok({
        recap: await service.unpublish(postId, expectedRevision, actorOf(request))
      });
    }
  );
}

function actorOf(request: FastifyRequest): EventRecapActor {
  return {
    adminUserId: request.adminUser?.id ?? null,
    canPublish: roleHasPermission(request.adminUser!.role, "life_posts:publish")
  };
}
