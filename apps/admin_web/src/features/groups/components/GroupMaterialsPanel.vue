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
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import { formatGroupDateTime, groupLabel, groupLabelItems } from "../group_presenters";
import type { GroupMaterialForm } from "../group_workspace_models";
import GroupPanelState from "./GroupPanelState.vue";

const form = defineModel<GroupMaterialForm>("form", { required: true });
const status = defineModel<GroupTaskStatus | "">("status", { required: true });
const materialType = defineModel<GroupMaterialType | "">("materialType", {
  required: true
});

defineProps<{
  filterState: AdminFilterBarState;
  materials: GroupMaterialAssignment[];
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  mutationPending: boolean;
  canManage: boolean;
  canCreate: boolean;
}>();

const emit = defineEmits<{
  retry: [];
  create: [];
  updateStatus: [material: GroupMaterialAssignment, status: GroupTaskStatus];
}>();

const { locale, t } = useI18n();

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
    <AdminFilterBar class="mb-3" :state="filterState">
      <v-select
        v-model="materialType"
        class="admin-filter-control"
        :label="t('Material type')"
        :items="groupLabelItems(t, 'materialType', groupMaterialTypeOptions, t('common.all'))"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-select
        v-model="status"
        class="admin-filter-control"
        :label="t('Status')"
        :items="groupLabelItems(t, 'task', groupTaskStatusOptions, t('common.all'))"
        density="compact"
        variant="outlined"
        hide-details
      />
    </AdminFilterBar>
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="compact" hover>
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
                {{ t("No materials match the current filters.") }}
              </td>
            </tr>
            <tr v-for="material in materials" :key="material.id">
              <td>
                <div class="font-weight-medium">{{ material.title }}</div>
                <div class="text-caption text-medium-emphasis">
                  {{ groupLabel(t, 'materialType', material.materialType) }} · {{ material.materialId }}
                </div>
              </td>
              <td class="text-no-wrap">
                {{
                  formatGroupDateTime(material.dueAt, locale) ||
                  t("common.notSet")
                }}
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
        <div>
          <p
            v-if="!pending && materials.length === 0"
            class="text-body-2 text-medium-emphasis py-3 mb-0"
          >
            {{ t("No materials match the current filters.") }}
          </p>
          <AdminMobileDataRow v-for="material in materials" :key="material.id">
            <strong>{{ material.title }}</strong>
            <span class="text-caption text-medium-emphasis">
              {{ groupLabel(t, 'materialType', material.materialType) }} · {{ material.materialId }}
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

    <v-divider class="my-4" />
    <div v-if="canManage" class="text-subtitle-2 mb-3">
      {{ t("Assign material") }}
    </div>
    <v-row v-if="canManage" dense>
      <v-col cols="12" md="4">
        <v-text-field
          v-model="form.title"
          :label="t('Title')"
          :disabled="mutationPending"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-select
          v-model="form.materialType"
          :label="t('Material type')"
          :disabled="mutationPending"
          :items="groupLabelItems(t, 'materialType', groupMaterialTypeOptions)"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="4">
        <v-text-field
          v-model="form.materialId"
          :label="t('Material ID')"
          :disabled="mutationPending"
          density="compact"
          variant="outlined"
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
        />
      </v-col>
      <v-col cols="12" md="5">
        <v-text-field
          v-model="form.dueAt"
          :label="t('Due')"
          :disabled="mutationPending"
          type="datetime-local"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-btn
          block
          color="primary"
          :disabled="!canCreate || mutationPending"
          :loading="mutationPending"
          @click="emit('create')"
        >
          {{ t("Assign") }}
        </v-btn>
      </v-col>
    </v-row>
  </GroupPanelState>
</template>
