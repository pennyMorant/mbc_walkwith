<script setup lang="ts">
import type {
  GroupMaterialAssignment,
  GroupMaterialType,
  GroupTaskStatus
} from "@mbc/api-contracts";

import {
  groupMaterialTypeOptions,
  groupTaskStatusOptions
} from "@/core/api/group_activity";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminContentName from "@/core/ui/AdminContentName.vue";
import AdminContentPicker from "@/core/ui/AdminContentPicker.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import { useFollowedTitle } from "@/core/ui/use_followed_title";
import type { FormErrors } from "@/core/ui/use_form_check";
import { emptyListText } from "@/core/ui/empty_list_text";
import { formatGroupDateTime, groupLabel, groupLabelItems } from "../group_presenters";
import type { GroupMaterialForm } from "../group_workspace_models";
import GroupPanelState from "./GroupPanelState.vue";

const form = defineModel<GroupMaterialForm>("form", { required: true });
/** A sermon's discussion is named by its sermon. */
function contentKind(type: Exclude<GroupMaterialType, "manual">) {
  return type === "sermon_discussion_guide" ? "sermon" : type;
}

const status = defineModel<GroupTaskStatus | "">("status", { required: true });
const materialType = defineModel<GroupMaterialType | "">("materialType", {
  required: true
});

defineProps<{
  filterState: AdminFilterBarState;
  materials: GroupMaterialAssignment[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  mutationPending: boolean;
  canManage: boolean;
  errors: FormErrors<"title" | "materialId" | "dueAt">;
}>();

const emit = defineEmits<{
  retry: [];
  create: [];
  updateStatus: [material: GroupMaterialAssignment, status: GroupTaskStatus];
}>();

const { locale, t } = useI18n();
const nameMaterial = useFollowedTitle(form);

function chooseType(type: GroupMaterialType) {
  form.value.materialType = type;
  form.value.materialId = "";
}

function updateStatus(
  material: GroupMaterialAssignment,
  nextStatus: GroupTaskStatus | null
) {
  if (nextStatus && nextStatus !== material.status) {
    emit("updateStatus", material, nextStatus);
  }
}
</script>

<template>
  <GroupPanelState
    :pending="pending"
    :error-message="errorMessage"
    :refresh-error-message="refreshErrorMessage"
    :command-error-message="commandErrorMessage"
    @retry="emit('retry')"
  >
    <AdminFilterBar class="pa-4" :state="filterState">
      <AdminFilterSelect
        v-model="materialType"
        :label="t('Material type')"
        :items="groupLabelItems(t, 'materialType', groupMaterialTypeOptions, t('common.all'))"
      />
      <AdminFilterSelect
        v-model="status"
        :label="t('Status')"
        :items="groupLabelItems(t, 'task', groupTaskStatusOptions, t('common.all'))"
      />
    </AdminFilterBar>
    <v-divider />
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="comfortable">
          <thead>
            <tr>
              <th>{{ t("Material") }}</th>
              <th>{{ t("Due") }}</th>
              <th>{{ t("Status") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!pending && materials.length === 0">
              <td colspan="3" class="text-medium-emphasis py-4">
                {{ emptyListText(t, filterState, "No materials match the current filters.", "empty.materials") }}
              </td>
            </tr>
            <tr v-for="material in materials" :key="material.id">
              <td>
                <div class="font-weight-medium">{{ material.title }}</div>
                <div class="text-caption text-medium-emphasis">
                  {{ groupLabel(t, 'materialType', material.materialType) }}
                  <template v-if="material.materialType !== 'manual'">
                    · <AdminContentName :kind="contentKind(material.materialType)" :id="material.materialId" />
                  </template>
                </div>
              </td>
              <td class="text-no-wrap">
                <template v-if="material.dueAt">
                  {{ formatGroupDateTime(material.dueAt, locale) }}
                </template>
                <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
              </td>
              <td style="min-width: 180px">
                <v-select
                :aria-label="t('Status')"
                  :model-value="material.status"
                  :items="groupLabelItems(t, 'task', groupTaskStatusOptions)"
                  :disabled="!canManage || mutationPending"
                  density="compact"
                  variant="outlined"
                  hide-details
                  @update:model-value="updateStatus(material, $event)"
                />
              </td>
            </tr>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div class="px-4">
          <p
            v-if="!pending && materials.length === 0"
            class="text-body-2 text-medium-emphasis py-3 mb-0"
          >
            {{ emptyListText(t, filterState, "No materials match the current filters.", "empty.materials") }}
          </p>
          <AdminMobileDataRow v-for="material in materials" :key="material.id">
            <span class="font-weight-medium">{{ material.title }}</span>
            <span class="text-caption text-medium-emphasis">
              {{ groupLabel(t, 'materialType', material.materialType) }}
                  <template v-if="material.materialType !== 'manual'">
                    · <AdminContentName :kind="contentKind(material.materialType)" :id="material.materialId" />
                  </template>
            </span>
            <template #meta>
              <span>
                {{ t("Due") }}:
                {{
                  formatGroupDateTime(material.dueAt, locale) ||
                  t("common.notSet")
                }}
              </span>
            </template>
            <template #actions>
              <v-select
                :aria-label="t('Status')"
                :model-value="material.status"
                :items="groupLabelItems(t, 'task', groupTaskStatusOptions)"
                :disabled="!canManage || mutationPending"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="updateStatus(material, $event)"
              />
            </template>
          </AdminMobileDataRow>
        </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />

    <div v-if="canManage" class="group-inline-form ma-4">
      <AdminSection :title="t('Assign material')" :level="3">
        <v-row dense>
        <v-col cols="12" md="4">
          <v-select
            :model-value="form.materialType"
            :label="t('Material type')"
            :disabled="mutationPending"
            :items="groupLabelItems(t, 'materialType', groupMaterialTypeOptions)"
            @update:model-value="chooseType"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col v-if="form.materialType !== 'manual'" cols="12" md="4">
          <AdminContentPicker
            v-model="form.materialId"
            :kind="contentKind(form.materialType)"
            :label="groupLabel(t, 'materialType', form.materialType)"
            :error-messages="errors.materialId"
            :disabled="mutationPending"
            @chosen="nameMaterial"
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model="form.title"
            :label="t('Title')"
            :error-messages="errors.title"
            :disabled="mutationPending"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-select
            v-model="form.status"
            :label="t('Status')"
            :disabled="mutationPending"
            :items="groupLabelItems(t, 'task', groupTaskStatusOptions)"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="5">
          <v-text-field
            v-model="form.dueAt"
            :label="t('Due')"
            :error-messages="errors.dueAt"
            :disabled="mutationPending"
            type="datetime-local"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-btn
            block
            color="primary"
            :disabled="mutationPending"
            :loading="mutationPending"
            @click="emit('create')"
          >
            {{ t("Assign") }}
          </v-btn>
        </v-col>
        </v-row>
      </AdminSection>
    </div>
  </GroupPanelState>
</template>

<style scoped>
/* The inline create form is an inset group inside the workspace card. */
.group-inline-form {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
