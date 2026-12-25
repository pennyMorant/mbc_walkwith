<script setup lang="ts">
import type { DiscipleshipAssignment } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { personNameOrShort } from "@/core/query/use_admin_name_options";

import {
  discipleshipAssignmentStatusTone,
  discipleshipLabel
} from "../discipleship_presenters";

defineProps<{
  assignments: DiscipleshipAssignment[];
  pages: ListPages;
  hasTasks: boolean;
  /** The selected journey's task titles by id, so progress reads by task. */
  taskTitles: ReadonlyMap<string, string>;
  memberNames: ReadonlyMap<string, string>;
  newcomerNames: ReadonlyMap<string, string>;
}>();

defineEmits<{ manageProgress: [assignment: DiscipleshipAssignment] }>();

const { t } = useI18n();
</script>

<template>
  <div class="mt-4 mx-n4">
    <AdminResponsiveTable>
      <template #desktop>
        <v-table density="comfortable">
          <thead>
            <tr>
              <th>{{ t("User") }}</th>
              <th>{{ t("Source") }}</th>
              <th>{{ t("Assignee") }}</th>
              <th>{{ t("Status") }}</th>
              <th>{{ t("Progress") }}</th>
              <th class="text-right">{{ t("Actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="assignments.length === 0">
              <td colspan="6" class="text-medium-emphasis">{{ t("No journey assignments yet.") }}</td>
            </tr>
            <tr v-for="assignment in assignments" :key="assignment.id">
              <td>
                <div class="font-weight-medium">
                  {{ personNameOrShort(t, memberNames, assignment.userId) }}
                </div>
                <div v-if="assignment.sourceId" class="text-caption text-medium-emphasis">
                  {{ personNameOrShort(t, newcomerNames, assignment.sourceId, "newcomer") }}
                </div>
              </td>
              <td>{{ discipleshipLabel(t, "source", assignment.sourceType) }}</td>
              <td>
                <template v-if="assignment.assigneeName">{{ assignment.assigneeName }}</template>
                <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
              </td>
              <td>
                <AdminStatusBadge
                  :label="discipleshipLabel(t, 'assignmentStatus', assignment.status)"
                  :tone="discipleshipAssignmentStatusTone(assignment.status)"
                />
              </td>
              <td>
                <div class="font-weight-medium admin-tabular">
                  {{ assignment.completedTaskCount }}/{{ assignment.taskTotalCount }}
                </div>
                <div v-if="assignment.progress.length === 0" class="text-caption text-medium-emphasis">
                  {{ t("No progress yet.") }}
                </div>
                <div
                  v-for="progress in assignment.progress"
                  :key="progress.id"
                  class="text-caption text-medium-emphasis"
                >
                  {{ taskTitles.get(progress.taskId) ?? t("discipleship.taskNotListed") }} · {{ discipleshipLabel(t, "taskStatus", progress.status) }}
                </div>
              </td>
              <td class="text-right">
                <v-btn
                  size="small"
                  variant="outlined"
                  :disabled="!hasTasks"
                  @click="$emit('manageProgress', assignment)"
                >
                  {{ t("Manage progress") }}
                </v-btn>
              </td>
            </tr>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div class="px-4">
          <div v-if="assignments.length === 0" class="text-medium-emphasis py-4">
            {{ t("No journey assignments yet.") }}
          </div>
          <AdminMobileDataRow
            v-for="assignment in assignments"
            :key="assignment.id"
          >
            <span class="font-weight-medium">{{ personNameOrShort(t, memberNames, assignment.userId) }}</span>
            <span class="text-caption text-medium-emphasis">
              {{ discipleshipLabel(t, "source", assignment.sourceType) }}<template v-if="assignment.sourceId">
                · {{ personNameOrShort(t, newcomerNames, assignment.sourceId, "newcomer") }}</template>
            </span>
            <template #trailing>
              <AdminStatusBadge
                :label="discipleshipLabel(t, 'assignmentStatus', assignment.status)"
                :tone="discipleshipAssignmentStatusTone(assignment.status)"
              />
            </template>
            <template #meta>
              <span>{{ t("Assignee") }}: {{ assignment.assigneeName || t("common.notSet") }}</span>
              <span>{{ t("Progress") }}: {{ assignment.completedTaskCount }}/{{ assignment.taskTotalCount }}</span>
              <span v-if="assignment.progress.length === 0">{{ t("No progress yet.") }}</span>
              <span v-for="progress in assignment.progress" :key="progress.id">
                {{ taskTitles.get(progress.taskId) ?? t("discipleship.taskNotListed") }} · {{ discipleshipLabel(t, "taskStatus", progress.status) }}
              </span>
            </template>
            <template #actions>
              <v-btn
                block
                size="small"
                variant="outlined"
                :disabled="!hasTasks"
                @click="$emit('manageProgress', assignment)"
              >
                {{ t("Manage progress") }}
              </v-btn>
            </template>
          </AdminMobileDataRow>
        </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />
  </div>
</template>
