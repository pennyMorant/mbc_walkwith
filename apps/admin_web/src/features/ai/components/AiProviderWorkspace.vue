<script setup lang="ts">
import type {
  AiProviderConfig,
  AiProviderTestResult
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import type {
  AiProviderForm,
  AiProviderSaveField
} from "../ai_management_models";
import AiProviderList from "./AiProviderList.vue";

const form = defineModel<AiProviderForm>("form", { required: true });
const props = defineProps<{
  providers: AiProviderConfig[];
  selectedProviderId: string;
  canManage: boolean;
  commandBusy: boolean;
  savePending: boolean;
  testPending: boolean;
  testResult: AiProviderTestResult | null;
  errorMessage: string;
  /** What Save found missing, shown under each field after a press. */
  errors: FormErrors<AiProviderSaveField>;
}>();

defineEmits<{
  select: [id: string];
  create: [];
  save: [];
  test: [];
}>();

const { t } = useI18n();
const selectedProvider = computed(() =>
  props.providers.find((provider) => provider.id === props.selectedProviderId)
);
</script>

<template>
  <div class="ai-providers">
    <AiProviderList
      :providers="providers"
      :selected-provider-id="selectedProviderId"
      :can-manage="canManage"
      @select="$emit('select', $event)"
      @create="$emit('create')"
    />

    <v-card class="ai-provider-editor">
      <AdminPanelHeader :title="t('ai.connection')">
        <template #actions>
          <v-switch
            v-model="form.enabled"
            color="primary"
            hide-details
            inset
            density="compact"
            :label="t('common.enabled')"
            :disabled="!canManage"
          />
        </template>
      </AdminPanelHeader>
      <div v-if="selectedProvider?.apiKeyConfigured" class="ai-provider-editor__key">
        <v-icon icon="mdi-lock-check-outline" size="16" />
        {{ t("ai.apiKey") }}
        <template v-if="selectedProvider.apiKeySuffix"> · ••••{{ selectedProvider.apiKeySuffix }}</template>
      </div>

      <!-- Short fields two to a row; the address and key take the full row. -->
      <div class="ai-provider-editor__fields">
        <v-text-field
          v-model="form.id"
          :label="t('common.internalKey')"
          :error-messages="errors.id"
          :disabled="!canManage || Boolean(selectedProviderId)"
        />
        <v-text-field
          v-model="form.label"
          :label="t('ai.displayName')"
          :error-messages="errors.label"
          :disabled="!canManage"
        />
        <v-select
          v-model="form.type"
          :items="['openai', 'gemini', 'openai_compatible']"
          :label="t('ai.providerType')"
          :disabled="!canManage"
        />
        <v-text-field
          v-model="form.defaultModel"
          :label="t('ai.defaultModel')"
          :error-messages="errors.defaultModel"
          :disabled="!canManage"
        />
        <v-text-field
          v-model="form.baseUrl"
          class="ai-provider-editor__wide"
          :label="t('ai.baseUrl')"
          :disabled="!canManage"
        />
        <v-text-field
          v-model="form.apiKey"
          class="ai-provider-editor__wide"
          type="password"
          autocomplete="new-password"
          :label="t('ai.apiKey')"
          :hint="t('ai.apiKeyHint')"
          persistent-hint
          :disabled="!canManage"
        />
      </div>

      <v-alert
        v-if="testResult"
        class="mt-2"
        :type="testResult.ok ? 'success' : 'error'"
        variant="tonal"
      >
        {{ testResult.ok ? t("ai.testSucceeded") : t("ai.testFailed") }}
        · {{ testResult.provider }}
        <template v-if="testResult.model"> / {{ testResult.model }}</template>
        <template v-if="testResult.errorCode"> ({{ testResult.errorCode }})</template>
      </v-alert>
      <v-alert
        v-if="errorMessage"
        class="mt-2"
        type="error"
        variant="tonal"
      >
        {{ errorMessage }}
      </v-alert>

      <div class="ai-provider-editor__actions">
        <v-btn
          variant="outlined"
          :loading="testPending"
          :disabled="!canManage || !selectedProviderId || commandBusy"
          @click="$emit('test')"
        >
          {{ t("ai.testConnection") }}
        </v-btn>
        <v-btn
          color="primary"
          :loading="savePending"
          :disabled="!canManage || commandBusy"
          @click="$emit('save')"
        >
          {{ t("common.save") }}
        </v-btn>
      </div>
    </v-card>
  </div>
</template>

<style scoped>
/* The providers on the left, the chosen one's connection on the right. */
.ai-providers {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) minmax(0, 2fr);
  align-items: start;
  gap: var(--mbc-space-lg);
}

.ai-provider-editor {
  padding: var(--mbc-space-lg);
}

.ai-provider-editor__key {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-xs);
  margin-top: var(--mbc-space-xs);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.ai-provider-editor__key .v-icon {
  color: var(--mbc-success);
}

.ai-provider-editor__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--mbc-space-md);
  margin-top: var(--mbc-space-xl);
}

.ai-provider-editor__wide {
  grid-column: 1 / -1;
}

.ai-provider-editor__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
  margin-top: var(--mbc-space-lg);
}

@media (max-width: 959px) {
  .ai-providers {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 599px) {
  .ai-provider-editor__fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .ai-provider-editor__actions > :deep(.v-btn) {
    flex: 1 1 100%;
  }
}
</style>
