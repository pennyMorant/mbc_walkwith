import type {
  AiBudgetPolicy,
  AiModelPolicy,
  AiProviderConfig
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  getAiManagement,
  saveAiBudget,
  saveAiModelPolicy,
  saveAiProvider,
  testAiProvider
} from "@/core/api/ai";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import type { AdminStatItem } from "@/core/ui/AdminStatGroup.vue";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";

import {
  budgetMatchesIntent,
  budgetSaveIntent,
  policyMatchesIntent,
  policySaveIntent,
  providerSaveIntent,
  type AiBudgetSaveIntent,
  type AiPolicySaveIntent,
  type AiProviderForm,
  type AiProviderSaveField,
  type AiProviderSaveIntent
} from "../ai_management_models";

type ProviderTestIntent = Readonly<{
  editorSession: number;
  providerId: string;
}>;

export function useAiManagementController() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedProviderId = ref("");
  const providerEditorSession = ref(0);
  const activeTab = ref("providers");
  const policyForms = ref<AiModelPolicy[]>([]);
  const providerForm = reactive<AiProviderForm>(emptyProviderForm());
  const budgetForm = reactive<AiBudgetPolicy>({
    monthlyTokenLimit: null,
    dailyTokenLimit: null
  });
  // Policies are saved one at a time, each against its own saved state.
  const savedPolicies = ref<AiModelPolicy[]>([]);
  const editor = useDrawerDirtyGuard({
    forms: {
      provider: () => providerForm,
      policies: () =>
        policyForms.value.filter((policy) => {
          const saved = savedPolicies.value.find(
            (item) => item.capability === policy.capability
          );
          return !saved || !policyMatchesIntent(policy, policySaveIntent(saved));
        }),
      budget: () => budgetForm
    }
  });
  const reportFailure = useCommandFailure(t);
  let providersHydrated = false;
  let policiesHydrated = false;
  let budgetHydrated = false;

  const managementQuery = useQuery({
    queryKey: ["ai-management"],
    queryFn: getAiManagement,
    enabled: () => authStore.can("ai:read")
  });
  const providers = computed(() => managementQuery.data.value?.providers ?? []);
  const canManage = computed(() => authStore.can("ai:manage"));
  const providerCheck = useFormCheck<AiProviderSaveField>(() => ({
    id: providerForm.id ? null : t("form.required"),
    label: providerForm.label ? null : t("form.required"),
    defaultModel: providerForm.defaultModel ? null : t("form.required")
  }));
  const overviewMetrics = computed<AdminStatItem[]>(() => {
    const limit = managementQuery.data.value?.budget.monthlyTokenLimit ?? null;
    return [
      {
        id: "today",
        label: t("ai.todayTokens"),
        value: managementQuery.data.value?.todayTokens ?? 0
      },
      {
        id: "month",
        label: t("ai.monthTokens"),
        value: managementQuery.data.value?.monthTokens ?? 0
      },
      {
        id: "limit",
        label: t("ai.monthlyTokenLimit"),
        // Without a limit the cell says so quietly, not at figure size.
        value: limit ?? t("ai.notConfigured"),
        quiet: limit === null
      }
    ];
  });

  const providerMutation = useMutation({
    mutationFn: (intent: AiProviderSaveIntent) =>
      saveAiProvider(intent.provider),
    onSuccess: async (provider, intent) => {
      toast.success(t("action.saved"));
      if (intent.editorSession === providerEditorSession.value) {
        selectedProviderId.value = provider.id;
      }
      showSavedProvider(provider, intent);
      await refreshManagement();
      showSavedProvider(provider, intent);
    },
    onError: (error, intent) =>
      reportFailure(error, intent.editorSession === providerEditorSession.value)
  });
  const policyMutation = useMutation({
    mutationFn: (intent: AiPolicySaveIntent) =>
      saveAiModelPolicy(intent.policy),
    onSuccess: async (policy, intent) => {
      toast.success(t("action.saved"));
      const current = policyForms.value.find(
        (item) => item.capability === intent.policy.capability
      );
      if (current && policyMatchesIntent(current, intent)) {
        Object.assign(current, policy);
      }
      savedPolicies.value = savedPolicies.value.map((item) =>
        item.capability === policy.capability ? { ...item, ...policy } : item
      );
      await refreshManagement();
    },
    onError: (error) => reportFailure(error, true)
  });
  const providerTestMutation = useMutation({
    mutationFn: (intent: ProviderTestIntent) =>
      testAiProvider(intent.providerId),
    onSuccess: () => refreshManagement()
  });
  const budgetMutation = useMutation({
    mutationFn: (intent: AiBudgetSaveIntent) => saveAiBudget(intent.budget),
    onSuccess: async (budget, intent) => {
      toast.success(t("action.saved"));
      if (budgetMatchesIntent(budgetForm, intent)) {
        Object.assign(budgetForm, budget);
        editor.markClean("budget");
      }
      await refreshManagement();
    },
    onError: (error) => reportFailure(error, true)
  });

  watch(
    () => managementQuery.data.value,
    (overview) => {
      if (!overview) return;
      if (!providersHydrated) {
        providersHydrated = true;
        const firstProvider = overview.providers[0];
        if (firstProvider) selectProvider(firstProvider.id);
      }
      if (!policiesHydrated) {
        policiesHydrated = true;
        policyForms.value = overview.policies.map((policy) => ({ ...policy }));
        savedPolicies.value = overview.policies.map((policy) => ({ ...policy }));
        editor.markClean("policies");
      }
      if (!budgetHydrated) {
        budgetHydrated = true;
        Object.assign(budgetForm, overview.budget);
        editor.markClean("budget");
      }
    },
    { immediate: true }
  );

  const queryErrorMessage = computed(() =>
    formatApiErrorMessage(managementQuery.error.value, t)
  );
  const initialQueryErrorMessage = computed(() =>
    managementQuery.data.value ? "" : queryErrorMessage.value
  );
  const refreshErrorMessage = computed(() =>
    managementQuery.data.value ? queryErrorMessage.value : ""
  );
  const providerErrorMessage = computed(() => {
    const saveError =
      providerMutation.variables.value?.editorSession ===
      providerEditorSession.value
        ? providerMutation.error.value
        : null;
    const testError = isCurrentProviderTest.value
      ? providerTestMutation.error.value
      : null;
    return formatApiErrorMessage(saveError || testError, t);
  });
  const policyErrorMessage = computed(() =>
    formatApiErrorMessage(policyMutation.error.value, t)
  );
  const budgetErrorMessage = computed(() =>
    formatApiErrorMessage(budgetMutation.error.value, t)
  );
  const isCurrentProviderTest = computed(
    () =>
      providerTestMutation.variables.value?.editorSession ===
        providerEditorSession.value &&
      providerTestMutation.variables.value?.providerId ===
        selectedProviderId.value
  );
  const visibleProviderTestResult = computed(() =>
    isCurrentProviderTest.value
      ? providerTestMutation.data.value ?? null
      : null
  );
  const providerSavePending = computed(
    () =>
      providerMutation.isPending.value &&
      providerMutation.variables.value?.editorSession ===
        providerEditorSession.value
  );
  const providerTestPending = computed(
    () => providerTestMutation.isPending.value && isCurrentProviderTest.value
  );
  const isManagementCommandBusy = computed(
    () =>
      providerMutation.isPending.value ||
      providerTestMutation.isPending.value ||
      policyMutation.isPending.value ||
      budgetMutation.isPending.value
  );
  const policySavingCapability = computed(() =>
    policyMutation.isPending.value
      ? policyMutation.variables.value?.policy.capability ?? null
      : null
  );

  /** The saved provider, if it is the one chosen now, also when chosen since. */
  function showSavedProvider(
    provider: AiProviderConfig,
    intent: AiProviderSaveIntent
  ) {
    if (selectedProviderId.value !== provider.id) return;
    editor.refill("provider", () => fillProvider(provider), intent.sent);
  }

  function populateProvider(provider: AiProviderConfig) {
    fillProvider(provider);
    editor.markClean("provider");
  }

  function fillProvider(provider: AiProviderConfig) {
    Object.assign(providerForm, {
      id: provider.id,
      label: provider.label,
      type: provider.type,
      enabled: provider.enabled,
      baseUrl: provider.baseUrl ?? "",
      apiKey: "",
      defaultModel: provider.defaultModel
    });
  }

  function newProvider() {
    providerEditorSession.value += 1;
    selectedProviderId.value = "";
    Object.assign(providerForm, emptyProviderForm(`provider_${Date.now()}`));
    editor.markClean("provider");
    providerCheck.reset();
  }

  function selectProvider(id: string) {
    const provider = providers.value.find((item) => item.id === id);
    if (!provider) return;
    providerEditorSession.value += 1;
    selectedProviderId.value = id;
    populateProvider(provider);
    providerCheck.reset();
  }

  function saveProvider() {
    if (isManagementCommandBusy.value || !providerCheck.check()) return;
    providerMutation.mutate(
      providerSaveIntent(
        providerForm,
        providerEditorSession.value,
        editor.values("provider")
      )
    );
  }

  function testSelectedProvider() {
    if (!selectedProviderId.value || isManagementCommandBusy.value) {
      return;
    }
    providerTestMutation.mutate({
      editorSession: providerEditorSession.value,
      providerId: selectedProviderId.value
    });
  }

  function savePolicy(policy: AiModelPolicy) {
    if (isManagementCommandBusy.value) return;
    policyMutation.mutate(policySaveIntent(policy));
  }

  function saveBudget() {
    if (isManagementCommandBusy.value) return;
    budgetMutation.mutate(budgetSaveIntent(budgetForm));
  }

  function refreshManagement() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["ai-management"]
    });
  }

  return {
    activeTab,
    budgetForm,
    budgetErrorMessage,
    budgetPending: budgetMutation.isPending,
    canManage,
    editor,
    isManagementCommandBusy,
    initialQueryErrorMessage,
    managementQuery,
    overviewMetrics,
    policyErrorMessage,
    policyForms,
    policySavingCapability,
    providerErrorMessage,
    providerErrors: providerCheck.errors,
    providerForm,
    providers,
    providerSavePending,
    providerTestPending,
    refreshErrorMessage,
    selectedProviderId,
    visibleProviderTestResult,
    newProvider: () => editor.requestLeave(newProvider, ["provider"]),
    refreshManagement,
    saveBudget,
    savePolicy,
    saveProvider,
    selectProvider: (id: string) =>
      editor.requestLeave(() => selectProvider(id), ["provider"]),
    testSelectedProvider
  };
}

function emptyProviderForm(id = ""): AiProviderForm {
  return {
    id,
    label: "",
    type: "openai",
    enabled: true,
    baseUrl: "",
    apiKey: "",
    defaultModel: "gpt-4o-mini"
  };
}
