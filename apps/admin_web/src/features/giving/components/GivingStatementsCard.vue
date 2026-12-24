<script setup lang="ts">
import type { GivingStatementView } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { GivingStatementFilterForm } from "../giving_workspace_models";
import {
  givingStatusItems,
  givingStatusTone,
  type GivingLabelGroup
} from "../giving_presenters";
import GivingRefreshError from "./GivingRefreshError.vue";

defineProps<{
  filters: GivingStatementFilterForm;
  filterState: AdminFilterBarState;
  yearItems: Array<{ title: string; value: number }>;
  statements: GivingStatementView[];
  canDownloadStatement: (statement: GivingStatementView) => boolean;
  downloadStatement: (statement: GivingStatementView) => void;
  downloadingStatementId: string | null;
  isPending: boolean;
  isDownloadingStatement: boolean;
  error: unknown;
  refreshError: unknown;
  dollars: (amountCents: number | undefined) => string;
  label: (group: GivingLabelGroup, value: string) => string;
}>();

defineEmits<{ retry: [] }>();

const { t } = useI18n();
const statusItems = computed(() =>
  givingStatusItems(t, "statementStatus", ["pending", "ready", "sent", "failed"])
);
</script>

<template>
  <AdminSection
    :title="t('givingPage.statements.title')"
    :description="t('givingPage.statements.subtitle')"
  >
    <v-card>
      <AdminFilterBar class="pa-4" :state="filterState">
        <AdminFilterSelect
          v-model="filters.year"
          :label="t('givingPage.year')"
          :items="yearItems"
          :set="filters.year !== yearItems[0]?.value"
        />
        <AdminFilterSelect
          v-model="filters.status"
          :label="t('givingPage.transactions.status')"
          :items="statusItems"
        />
      </AdminFilterBar>
      <v-divider />
      <v-progress-linear v-if="isPending" indeterminate color="primary" />
      <v-alert v-else-if="error" type="error" variant="tonal" class="ma-4">
        {{ formatApiErrorMessage(error, t) }}
      </v-alert>
      <template v-else>
        <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
        <AdminResponsiveTable>
          <template #desktop>
            <v-table hover>
              <thead>
                <tr>
                  <th>{{ t("givingPage.statements.donor") }}</th>
                  <th>{{ t("givingPage.year") }}</th>
                  <th class="text-right">{{ t("givingPage.statements.total") }}</th>
                  <th>{{ t("givingPage.transactions.status") }}</th>
                  <th>{{ t("givingPage.statements.document") }}</th>
                  <th>{{ t("Actions") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="statements.length === 0">
                  <td colspan="6" class="text-center text-medium-emphasis py-8">
                    {{ t("giving.noStatements") }}
                  </td>
                </tr>
                <tr v-for="statement in statements" :key="statement.id">
                  <td>{{ statement.donorName || statement.userId || t("All donors") }}</td>
                  <td>{{ statement.taxYear }}</td>
                  <td class="admin-num text-no-wrap">{{ dollars(statement.totalAmountCents) }}</td>
                  <td>
                    <AdminStatusBadge
                      :label="label('statementStatus', statement.status)"
                      :tone="givingStatusTone(statement.status)"
                    />
                  </td>
                  <td>
                    {{ statement.downloadAvailable ? t("givingPage.statements.pdfReady") : t("givingPage.statements.pdfMissing") }}
                  </td>
                  <td>
                    <v-btn
                      size="small"
                      variant="outlined"
                      :disabled="isDownloadingStatement || !canDownloadStatement(statement)"
                      :loading="isDownloadingStatement && downloadingStatementId === statement.id"
                      @click="downloadStatement(statement)"
                    >
                      {{ t("givingPage.statements.download") }}
                    </v-btn>
                  </td>
                </tr>
              </tbody>
            </v-table>
          </template>
          <template #mobile>
            <div class="px-4">
              <div
                v-if="statements.length === 0"
                class="text-center text-medium-emphasis py-8"
              >
                {{ t("giving.noStatements") }}
              </div>
              <AdminMobileDataRow
                v-for="statement in statements"
                :key="statement.id"
              >
                <strong>{{ statement.donorName || statement.userId || t("All donors") }}</strong>
                <span>{{ statement.taxYear }} · {{ dollars(statement.totalAmountCents) }}</span>
                <template #trailing>
                  <AdminStatusBadge
                    :label="label('statementStatus', statement.status)"
                    :tone="givingStatusTone(statement.status)"
                  />
                </template>
                <template #meta>
                  <span>{{ statement.downloadAvailable ? t("givingPage.statements.pdfReady") : t("givingPage.statements.pdfMissing") }}</span>
                </template>
                <template #actions>
                  <v-btn
                    block
                    size="small"
                    variant="outlined"
                    :disabled="isDownloadingStatement || !canDownloadStatement(statement)"
                    :loading="isDownloadingStatement && downloadingStatementId === statement.id"
                    @click="downloadStatement(statement)"
                  >
                    {{ t("givingPage.statements.download") }}
                  </v-btn>
                </template>
              </AdminMobileDataRow>
            </div>
          </template>
        </AdminResponsiveTable>
      </template>
    </v-card>
  </AdminSection>
</template>
