import { contentLocalizationAutoTranslateRequestSchema, contentLocalizationUpsertSchema, contentLocalizationResourceIdSchema, contentLocaleSchema, localizedResourceTypeSchema, type AdminPermission, type LocalizedResourceType } from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { ContentLocalizationResourceDirectory, ContentLocalizationService } from "./content-localization.service.js";
import type { AiManagementService } from "../ai/ai-management.service.js";
import type { AuditService } from "../audit/audit.service.js";
import { AiRateLimiter, enforceAiRateLimit } from "../ai/ai-rate-limiter.js";
import {
  contentTranslationChunkCount,
  type ContentTranslationProviderCall,
  type ContentTranslationService
} from "./content_translation.service.js";

type AdminPreHandler = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/**
 * A saved translation, written by hand or generated, is audited by
 * ContentLocalizationService in its transaction. The AI provider calls of a
 * generated one are logged here, call by call.
 */
export async function registerContentLocalizationRoutes(app: FastifyInstance, service: ContentLocalizationService, directory: ContentLocalizationResourceDirectory, translationService: ContentTranslationService, aiManagementService: AiManagementService, auditService: AuditService, rateLimiter: AiRateLimiter, permission: PermissionPreHandler) {
  /** Visitors read the translations of what is published, as its own text. */
  async function requireWrite(params: ReturnType<typeof parseParams>, request: FastifyRequest, reply: FastifyReply) {
    await permission(permissionFor(params.resourceType))(request, reply);
    const { publishPermission } = await service.requireResource(params.resourceType, params.resourceId, directory);
    if (publishPermission) await permission(publishPermission)(request, reply);
  }

  app.get("/v1/admin/content-localizations/:resourceType/:resourceId", async (request, reply) => {
    const params = parseParams(request.params);
    await permission(permissionFor(params.resourceType))(request, reply);
    await service.requireResource(params.resourceType, params.resourceId, directory);
    return ok({ items: await service.list(params.resourceType, params.resourceId) });
  });
  app.put("/v1/admin/content-localizations/:resourceType/:resourceId/:locale", async (request, reply) => {
    const params = parseParams(request.params);
    await requireWrite(params, request, reply);
    const input = parseRequest(contentLocalizationUpsertSchema, { ...(request.body as object), locale: params.locale, source: "admin", provider: null, model: null });
    return ok(await service.saveByAdmin(params.resourceType, params.resourceId, input, directory, request.adminUser!.id));
  });
  app.post("/v1/admin/content-localizations/:resourceType/:resourceId/:locale/auto-translate", async (request, reply) => {
    const params = parseParams(request.params);
    await requireWrite(params, request, reply);
    await permission("ai:use")(request, reply);
    const input = parseRequest(contentLocalizationAutoTranslateRequestSchema, request.body);
    const source = await service.writableSource(params.resourceType, params.resourceId, input.sourceVersion, directory);
    await aiManagementService.assertBudgetForTask("content_translation", {
      inputCharacters: Object.values(source.sourceFields).reduce(
        (total, field) => total + field.length,
        0
      ),
      providerCalls: contentTranslationChunkCount(source.sourceFields)
    });
    enforceAiRateLimit(reply, await rateLimiter.check("admin", request.adminUser!.id), "admin");
    const localized = await translationService.generate({
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      locale: params.locale,
      sourceVersion: input.sourceVersion,
      fields: source.sourceFields,
      actorAdminUserId: request.adminUser!.id,
      onProviderCall: (call) => recordProviderCall({
        auditService,
        actorUserId: request.adminUser!.id,
        resourceType: params.resourceType,
        resourceId: params.resourceId,
        locale: params.locale,
        sourceVersion: input.sourceVersion,
        call
      })
    });
    return ok(localized.localized);
  });
}

async function recordProviderCall(input: {
  auditService: AuditService;
  actorUserId: string;
  resourceType: LocalizedResourceType;
  resourceId: string;
  locale: string;
  sourceVersion: number;
  call: ContentTranslationProviderCall;
}) {
  const { call } = input;
  const usage = call.inputTokens === undefined || call.outputTokens === undefined
    ? undefined
    : {
        inputTokens: call.inputTokens,
        outputTokens: call.outputTokens,
        totalTokens: call.inputTokens === null || call.outputTokens === null
          ? null
          : call.inputTokens + call.outputTokens
      };
  await input.auditService.record({
    actorUserId: input.actorUserId,
    action:
      call.outcome === "generated"
        ? "ai.content_translation.generate"
        : "ai.content_translation.failed",
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    afterJson: {
      outcome: call.outcome,
      task: "content_translation",
      locale: input.locale,
      sourceVersion: input.sourceVersion,
      field: call.field,
      chunkIndex: call.chunkIndex,
      ...(call.provider ? { provider: call.provider } : {}),
      ...(call.model ? { model: call.model } : {}),
      ...(usage ? { usage } : {}),
      ...(call.latencyMs !== undefined ? { latencyMs: call.latencyMs } : {}),
      ...(call.errorCode ? { error: { code: call.errorCode } } : {})
    }
  });
}

function parseParams(value: unknown) {
  const params = value as { resourceType?: string; resourceId?: string; locale?: string };
  return { resourceType: parseRequest(localizedResourceTypeSchema, params.resourceType), resourceId: parseRequest(contentLocalizationResourceIdSchema, params.resourceId), locale: parseRequest(contentLocaleSchema, params.locale ?? "en") };
}
function permissionFor(
  type: LocalizedResourceType
): AdminPermission {
  if (type === "life_post" || type === "event_recap") return "life_posts:update";
  return "sermons:update";
}
