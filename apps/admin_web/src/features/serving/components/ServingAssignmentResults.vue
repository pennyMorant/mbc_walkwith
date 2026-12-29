<script setup lang="ts">
import type {
  ServingAssignment,
  ServingAssignmentStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { formatServingDateTime } from "../serving_presenters";
import { servingAssignmentStatusTone, servingLabel } from "../serving_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  assignments: ServingAssignment[];
  loading: boolean;
  canManage: boolean;
  updatePending: boolean;
}>();

const emit = defineEmits<{
  updateStatus: [
    assignment: ServingAssignment,
    status: ServingAssignmentStatus
  ];
}>();

const { locale, t } = useI18n();
const confirm = useConfirmAction();

function askCancel(assignment: ServingAssignment) {
  confirm.ask({
    title: withNames(t("confirm.assignmentCancel.title"), {
      name: assignment.memberDisplayName
    }),
    message: withNames(t("confirm.assignmentCancel.message"), {
      assignment: assignment.title
    }),
    confirmLabel: t("confirm.assignmentCancel.action"),
    cancelLabel: t("confirm.keep"),
    icon: "mdi-close-circle-outline",
    action: () => emit("updateStatus", assignment, "cancelled")
  });
}
</script>

<template>
  <AdminResponsiveTable>
    <template #desktop>
      <v-table density="comfortable">
        <thead>
          <tr>
            <th>{{ t("Assignment") }}</th>
            <th>{{ t("Member") }}</th>
            <th>{{ t("Time") }}</th>
            <th>{{ t("Status") }}</th>
            <th class="text-right">{{ t("common.actions") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!loading && assignments.length === 0">
            <td colspan="5" class="text-medium-emphasis py-6">
              {{ emptyListText(t, filterState, "No assignments match the current filters.", "empty.assignments") }}
            </td>
          </tr>
          <tr v-for="assignment in assignments" :key="assignment.id">
            <td>
              <div class="font-weight-medium">{{ assignment.title }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ assignment.teamName }} · {{ assignment.roleName }}
              </div>
            </td>
            <td>
              <div>{{ assignment.memberDisplayName }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ assignment.memberEmail }}
              </div>
            </td>
            <td class="text-no-wrap">{{ formatServingDateTime(assignment.startsAt, locale) }}</td>
            <td>
              <AdminStatusBadge
                :label="servingLabel(t, 'assignmentStatus', assignment.status)"
                :tone="servingAssignmentStatusTone(assignment.status)"
              />
            </td>
            <td class="text-right text-no-wrap">
              <v-btn
                v-if="canManage && assignment.status !== 'confirmed'"
                icon
                size="small"
                density="comfortable"
                variant="text"
                class="text-medium-emphasis"
                :aria-label="t('Confirm')"
                :title="t('Confirm')"
                :disabled="updatePending"
                @click="$emit('updateStatus', assignment, 'confirmed')"
              >
                <v-icon icon="mdi-check-circle-outline" size="18" />
              </v-btn>
              <v-btn
                v-if="canManage && assignment.status !== 'cancelled'"
                icon
                size="small"
                density="comfortable"
                variant="text"
                class="text-medium-emphasis"
                :aria-label="t('confirm.assignmentCancel.action')"
                :title="t('confirm.assignmentCancel.action')"
                :disabled="updatePending"
                @click="askCancel(assignment)"
              >
                <v-icon icon="mdi-close-circle-outline" size="18" />
              </v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
    </template>
    <template #mobile>
      <div class="px-4">
        <div v-if="!loading && assignments.length === 0" class="text-medium-emphasis py-6">
          {{ emptyListText(t, filterState, "No assignments match the current filters.", "empty.assignments") }}
        </div>
        <AdminMobileDataRow
          v-for="assignment in assignments"
          :key="assignment.id"
        >
          <span class="font-weight-medium">{{ assignment.title }}</span>
          <span class="text-caption text-medium-emphasis">{{ assignment.teamName }} · {{ assignment.roleName }}</span>
          <template #trailing>
            <AdminStatusBadge
              :label="servingLabel(t, 'assignmentStatus', assignment.status)"
              :tone="servingAssignmentStatusTone(assignment.status)"
            />
          </template>
          <template #meta>
            <span>{{ assignment.memberDisplayName }} · {{ assignment.memberEmail }}</span>
            <span>{{ formatServingDateTime(assignment.startsAt, locale) }}</span>
            <span>{{ assignment.location || t("common.notSet") }}</span>
          </template>
          <template v-if="canManage" #actions>
            <div class="d-flex flex-wrap justify-end ga-1">
              <v-btn
                v-if="assignment.status !== 'confirmed'"
                size="small"
                variant="outlined"
                :disabled="updatePending"
                @click="$emit('updateStatus', assignment, 'confirmed')"
              >
                {{ t("Confirm") }}
              </v-btn>
              <v-btn
                v-if="assignment.status !== 'cancelled'"
                size="small"
                variant="text"
                :disabled="updatePending"
                @click="askCancel(assignment)"
              >
                {{ t("confirm.assignmentCancel.action") }}
              </v-btn>
            </div>
          </template>
        </AdminMobileDataRow>
      </div>
    </template>
  </AdminResponsiveTable>
  <AdminConfirmAction :confirm="confirm" />
</template>
