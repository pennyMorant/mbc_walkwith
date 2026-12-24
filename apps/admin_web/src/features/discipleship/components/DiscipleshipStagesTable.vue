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
  <AdminResponsiveTable class="mt-4 mx-n4">
    <template #desktop>
      <v-table density="comfortable">
        <thead>
          <tr>
            <th>{{ t("discipleship.stage") }}</th>
            <th>{{ t("Description") }}</th>
            <th class="text-right">{{ t("Order") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="stages.length === 0">
            <td colspan="3" class="text-medium-emphasis">{{ t("discipleship.noStages") }}</td>
          </tr>
          <tr v-for="stage in stages" :key="stage.id">
            <td>
              <div class="font-weight-medium">{{ stage.title }}</div>
              <div class="text-caption text-medium-emphasis">{{ stage.id }}</div>
            </td>
            <td>
              <template v-if="stage.description">{{ stage.description }}</template>
              <span v-else class="text-disabled" :title="t('common.notSet')">—</span>
            </td>
            <td class="text-right admin-tabular">{{ stage.position + 1 }}</td>
          </tr>
        </tbody>
      </v-table>
    </template>
    <template #mobile>
      <div class="px-4">
        <div v-if="stages.length === 0" class="text-medium-emphasis py-4">
          {{ t("discipleship.noStages") }}
        </div>
        <AdminMobileDataRow v-for="stage in stages" :key="stage.id">
          <span class="font-weight-medium">{{ stage.position + 1 }}. {{ stage.title }}</span>
          <span class="text-caption text-medium-emphasis">{{ stage.id }}</span>
          <template v-if="stage.description" #meta>
            <span>{{ stage.description }}</span>
          </template>
        </AdminMobileDataRow>
      </div>
    </template>
  </AdminResponsiveTable>
</template>
