<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminStatGroup from "@/core/ui/AdminStatGroup.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";

import AiBudgetPanel from "../components/AiBudgetPanel.vue";
import AiPolicyPanel from "../components/AiPolicyPanel.vue";
import AiProviderWorkspace from "../components/AiProviderWorkspace.vue";
import AiUsagePanel from "../components/AiUsagePanel.vue";
import { useAiManagementController } from "../composables/use_ai_management_controller";

const { t } = useI18n();
const {
  activeTab,
  budgetErrorMessage,
  budgetForm,
  budgetPending,
  canManage,
  editor,
  initialQueryErrorMessage,
  isManagementCommandBusy,
  managementQuery,
  overviewMetrics,
  policyErrorMessage,
  policyForms,
  policySavingCapability,
  providerErrorMessage,
  providerErrors,
  providerForm,
  providers,
  providerSavePending,
  providerTestPending,
  refreshErrorMessage,
  selectedProviderId,
  visibleProviderTestResult,
  newProvider,
  refreshManagement,
  saveBudget,
  savePolicy,
  saveProvider,
  selectProvider,
  testSelectedProvider
} = useAiManagementController();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('ai.title')" :subtitle="t('ai.subtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="managementQuery.isFetching.value"
          @refresh="refreshManagement"
        />
      </template>
      <template #tabs>
        <v-tabs v-model="activeTab" show-arrows>
          <v-tab value="providers">{{ t("ai.providers") }}</v-tab>
          <v-tab value="policies">{{ t("ai.policies") }}</v-tab>
          <v-tab value="usage">{{ t("ai.usage") }}</v-tab>
          <v-tab value="budget">{{ t("ai.budget") }}</v-tab>
        </v-tabs>
      </template>
    </AdminPageHeader>

    <!-- AdminDataState renders its content without a wrapper, so the gap
         under the tabs sits on this element. -->
    <div class="mt-6">
      <AdminDataState
        :pending="managementQuery.isPending.value && !managementQuery.data.value"
        :error-message="initialQueryErrorMessage"
        :empty="false"
        empty-title=""
        :retry-label="t('common.refresh')"
        @retry="refreshManagement"
      >
        <AdminRetryAlert
          :message="refreshErrorMessage"
          :retry-label="t('common.refresh')"
          class="mb-4"
          @retry="refreshManagement"
        />
        <AdminStatGroup :items="overviewMetrics" />

        <v-window v-model="activeTab" class="mt-8">
          <v-window-item value="providers">
            <AiProviderWorkspace
              v-model:form="providerForm"
              :providers="providers"
              :selected-provider-id="selectedProviderId"
              :can-manage="canManage && !providerSavePending"
              :command-busy="isManagementCommandBusy"
              :save-pending="providerSavePending"
              :test-pending="providerTestPending"
              :test-result="visibleProviderTestResult"
              :error-message="providerErrorMessage"
              :errors="providerErrors"
              @select="selectProvider"
              @create="newProvider"
              @save="saveProvider"
              @test="testSelectedProvider"
            />
          </v-window-item>
          <v-window-item value="policies">
            <AiPolicyPanel
              v-model:policies="policyForms"
              :providers="providers"
              :can-manage="canManage && !policySavingCapability"
              :command-busy="isManagementCommandBusy"
              :saving-capability="policySavingCapability"
              :error-message="policyErrorMessage"
              @save="savePolicy"
            />
          </v-window-item>
          <v-window-item value="usage">
            <AiUsagePanel :records="managementQuery.data.value?.usage ?? []" />
          </v-window-item>
          <v-window-item value="budget">
            <AiBudgetPanel
              v-model="budgetForm"
              :can-manage="canManage && !budgetPending"
              :command-busy="isManagementCommandBusy"
              :pending="budgetPending"
              :error-message="budgetErrorMessage"
              @save="saveBudget"
            />
          </v-window-item>
        </v-window>
      </AdminDataState>
    </div>
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>
