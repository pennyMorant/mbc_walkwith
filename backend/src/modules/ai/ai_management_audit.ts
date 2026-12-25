import type {
  AiBudgetPolicy,
  AiModelPolicy,
  AiProviderConfig
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

// The audit rows of AI configuration changes, written in the transaction that
// stores the configuration. They name what was configured, never a key.

export function aiProviderUpdateAudit(
  actorAdminUserId: string,
  provider: AiProviderConfig
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "ai.provider.update",
    resourceType: "ai_provider",
    resourceId: provider.id,
    afterJson: {
      provider: provider.id,
      type: provider.type,
      enabled: provider.enabled,
      model: provider.defaultModel,
      apiKeyConfigured: provider.apiKeyConfigured
    }
  };
}

export function aiPolicyUpdateAudit(
  actorAdminUserId: string,
  policy: AiModelPolicy
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "ai.policy.update",
    resourceType: "ai_policy",
    resourceId: policy.capability,
    afterJson: {
      capability: policy.capability,
      providerId: policy.providerId,
      model: policy.model,
      fallbackProviderId: policy.fallbackProviderId,
      fallbackModel: policy.fallbackModel,
      maxOutputTokens: policy.maxOutputTokens,
      timeoutMs: policy.timeoutMs
    }
  };
}

export function aiBudgetUpdateAudit(
  actorAdminUserId: string,
  budget: AiBudgetPolicy
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "ai.budget.update",
    resourceType: "ai_budget",
    resourceId: "runtime",
    afterJson: budget
  };
}
