<script setup lang="ts">
import type { DiscipleshipStage } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";

defineProps<{
  stages: DiscipleshipStage[];
}>();

const { t } = useI18n();
</script>

<template>
  <AdminResponsiveTable class="mt-3">
    <template #desktop>
      <v-table density="compact" hover>
        <thead>
          <tr>
            <th>{{ t("Order") }}</th>
            <th>{{ t("discipleship.stage") }}</th>
            <th>{{ t("Description") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="stages.length === 0">
            <td colspan="3">{{ t("discipleship.noStages") }}</td>
          </tr>
          <tr v-for="stage in stages" :key="stage.id">
            <td>{{ stage.position + 1 }}</td>
            <td>
              <div class="font-weight-medium">{{ stage.title }}</div>
              <div class="text-caption text-medium-emphasis">{{ stage.id }}</div>
            </td>
            <td>{{ stage.description || t("common.notSet") }}</td>
          </tr>
        </tbody>
      </v-table>
    </template>
    <template #mobile>
      <div v-if="stages.length === 0" class="text-medium-emphasis py-4">
        {{ t("discipleship.noStages") }}
      </div>
      <AdminMobileDataRow v-for="stage in stages" :key="stage.id">
        <strong>{{ stage.position + 1 }}. {{ stage.title }}</strong>
        <span>{{ stage.id }}</span>
        <template #meta>
          <span>{{ stage.description || t("common.notSet") }}</span>
        </template>
      </AdminMobileDataRow>
    </template>
  </AdminResponsiveTable>
</template>
