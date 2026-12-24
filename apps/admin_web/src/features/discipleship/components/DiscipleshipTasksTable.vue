<script setup lang="ts">
import type {
  DiscipleshipStage,
  DiscipleshipTask
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import { discipleshipLabel } from "../discipleship_presenters";

const props = defineProps<{
  stages: DiscipleshipStage[];
  tasks: DiscipleshipTask[];
}>();

const { t } = useI18n();

function stageTitle(stageId: string | null) {
  if (!stageId) {
    return t("No stage");
  }
  return props.stages.find((stage) => stage.id === stageId)?.title ?? stageId;
}
</script>

<template>
  <AdminResponsiveTable class="mt-4 mx-n4">
    <template #desktop>
      <v-table density="comfortable">
        <thead>
          <tr>
            <th>{{ t("discipleship.task") }}</th>
            <th>{{ t("discipleship.stage") }}</th>
            <th>{{ t("discipleship.taskReference") }}</th>
            <th class="text-right">{{ t("Order") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="tasks.length === 0">
            <td colspan="4" class="text-medium-emphasis">{{ t("No tasks yet.") }}</td>
          </tr>
          <tr v-for="task in tasks" :key="task.id">
            <td>
              <div class="font-weight-medium">{{ task.title }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ task.description || task.id }}
              </div>
            </td>
            <td>{{ stageTitle(task.stageId) }}</td>
            <td>
              <div>{{ discipleshipLabel(t, "reference", task.referenceType) }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ task.referenceId || t("common.notSet") }}
              </div>
            </td>
            <td class="text-right admin-tabular">{{ task.position + 1 }}</td>
          </tr>
        </tbody>
      </v-table>
    </template>
    <template #mobile>
      <div class="px-4">
        <div v-if="tasks.length === 0" class="text-medium-emphasis py-4">
          {{ t("No tasks yet.") }}
        </div>
        <AdminMobileDataRow v-for="task in tasks" :key="task.id">
          <span class="font-weight-medium">{{ task.position + 1 }}. {{ task.title }}</span>
          <span class="text-caption text-medium-emphasis">{{ task.description || task.id }}</span>
          <template #meta>
            <span>{{ t("discipleship.stage") }}: {{ stageTitle(task.stageId) }}</span>
            <span>{{ discipleshipLabel(t, "reference", task.referenceType) }} · {{ task.referenceId || t("common.notSet") }}</span>
          </template>
        </AdminMobileDataRow>
      </div>
    </template>
  </AdminResponsiveTable>
</template>
