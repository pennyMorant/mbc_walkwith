<script setup lang="ts">
import type { AiModelPolicy, AiProviderConfig } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminSection from "@/core/ui/AdminSection.vue";

const policies = defineModel<AiModelPolicy[]>("policies", { required: true });
const props = defineProps<{
  providers: AiProviderConfig[];
  canManage: boolean;
  commandBusy: boolean;
  savingCapability: string | null;
  errorMessage: string;
}>();

defineEmits<{ save: [policy: AiModelPolicy] }>();

const { t } = useI18n();

function providerItems(excludedId?: string) {
  return props.providers
    .filter((provider) => provider.id !== excludedId)
    .map((provider) => ({ title: provider.label, value: provider.id }));
}

function capabilityLabel(capability: AiModelPolicy["capability"]) {
  return t(`ai.capability.${capability}`);
}
</script>

<template>
  <AdminSection :title="t('ai.taskPolicies')" :description="t('ai.policyHelp')">
    <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-4">
      {{ errorMessage }}
    </v-alert>

    <div v-if="policies.length > 0" class="ai-policies">
      <v-card v-for="policy in policies" :key="policy.capability" class="ai-policy">
        <AdminPanelHeader :title="capabilityLabel(policy.capability)" :subtitle="policy.capability">
          <template #actions>
            <v-btn
              variant="outlined"
              size="small"
              :disabled="!canManage || commandBusy"
              :loading="savingCapability === policy.capability"
              @click="$emit('save', policy)"
            >
              {{ t("common.save") }}
            </v-btn>
          </template>
        </AdminPanelHeader>

        <!-- Short fields two to a row: who answers, then who answers when it cannot, then limits. -->
        <div class="ai-policy__fields">
          <v-select
            v-model="policy.providerId"
            :items="providerItems()"
            :label="t('ai.provider')"
            :disabled="!canManage"
          />
          <v-text-field
            v-model="policy.model"
            :label="t('ai.model')"
            :disabled="!canManage"
          />
          <v-select
            v-model="policy.fallbackProviderId"
            :items="[
              { title: t('common.notSet'), value: null },
              ...providerItems(policy.providerId)
            ]"
            :label="t('ai.fallbackProvider')"
            :disabled="!canManage"
          />
          <v-text-field
            v-model="policy.fallbackModel"
            :label="t('ai.fallbackModel')"
            :disabled="!canManage || !policy.fallbackProviderId"
          />
          <v-text-field
            v-model.number="policy.timeoutMs"
            type="number"
            min="1"
            :label="t('ai.timeout')"
            :disabled="!canManage"
          />
          <v-text-field
            v-model.number="policy.maxOutputTokens"
            type="number"
            min="1"
            :label="t('ai.maxOutput')"
            :disabled="!canManage"
          />
        </div>
      </v-card>
    </div>

    <v-card v-else class="ai-policy-empty">
      {{ t("ai.notConfigured") }}
    </v-card>
  </AdminSection>
</template>

<style scoped>
.ai-policies {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--mbc-space-lg);
}

.ai-policy {
  padding: var(--mbc-space-lg);
}

.ai-policy__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--mbc-space-md);
  margin-top: var(--mbc-space-lg);
}

.ai-policy-empty {
  padding: var(--mbc-space-xl) var(--mbc-space-lg);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  text-align: center;
}

@media (max-width: 1279px) {
  .ai-policies {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 599px) {
  .ai-policy__fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
