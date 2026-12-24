<script setup lang="ts">
import type {
  GivingTransaction,
  GivingTransactionStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import type { GivingLabelGroup } from "../giving_presenters";

defineProps<{
  transaction: GivingTransaction | null;
  dollars: (amountCents: number | undefined) => string;
  dateTime: (value: string | null | undefined) => string;
  fundName: (fundId: string | null) => string;
  label: (group: GivingLabelGroup, value: string) => string;
  statusColor: (status: GivingTransactionStatus) => string;
}>();

const drawer = defineModel<boolean>({ required: true });
const { t } = useI18n();
</script>

<template>
  <AdminResponsiveDrawer v-model="drawer" :desktop-width="460">
    <div v-if="transaction" class="pa-5">
      <AdminDrawerHeader
        :title="t('givingDrawer.transaction.title')"
        :subtitle="transaction.id"
        :close-label="t('common.close')"
        @close="drawer = false"
      >
        <template #meta>
          <AdminCopyButton :value="transaction.id" :label="t('action.copy')" />
          <v-chip size="small" variant="tonal" :color="statusColor(transaction.status)">
            {{ label("transactionStatus", transaction.status) }}
          </v-chip>
        </template>
      </AdminDrawerHeader>

      <v-card class="pa-4 mt-5" variant="outlined">
        <div>
          <div class="text-caption text-medium-emphasis">
            {{ t("givingDrawer.transaction.amount") }}
          </div>
          <div class="text-h6 font-weight-bold admin-tabular">
            {{ dollars(transaction.amountCents) }}
          </div>
        </div>
      </v-card>

      <v-list class="mt-4" density="compact">
        <v-list-item
          :title="t('givingDrawer.transaction.donor')"
          :subtitle="transaction.donorName || t('givingDrawer.transaction.anonymous')"
        />
        <v-list-item
          :title="t('givingDrawer.transaction.donorEmail')"
          :subtitle="transaction.donorEmail || t('common.notSet')"
        >
          <template v-if="transaction.donorEmail" #append>
            <AdminCopyButton :value="transaction.donorEmail" />
          </template>
        </v-list-item>
        <v-list-item
          :title="t('givingDrawer.transaction.payer')"
          :subtitle="transaction.billingName || t('common.notSet')"
        />
        <v-list-item
          :title="t('givingDrawer.transaction.payerEmail')"
          :subtitle="transaction.billingEmail || t('common.notSet')"
        >
          <template v-if="transaction.billingEmail" #append>
            <AdminCopyButton :value="transaction.billingEmail" />
          </template>
        </v-list-item>
        <v-list-item
          :title="t('givingDrawer.transaction.fund')"
          :subtitle="fundName(transaction.fundId)"
        />
        <v-list-item
          :title="t('givingDrawer.transaction.category')"
          :subtitle="label('category', transaction.category)"
        />
        <v-list-item :title="t('givingDrawer.transaction.fees')" :subtitle="dollars(transaction.feeCents)" />
        <v-list-item :title="t('givingDrawer.transaction.net')" :subtitle="dollars(transaction.netAmountCents)" />
        <v-list-item
          :title="t('givingDrawer.transaction.refunded')"
          :subtitle="dollars(transaction.refundedAmountCents)"
        />
        <v-list-item
          :title="t('givingDrawer.transaction.reconciliation')"
          :subtitle="label('reconciliationStatus', transaction.reconciliationStatus)"
        />
        <v-list-item
          :title="t('givingDrawer.transaction.payoutId')"
          :subtitle="transaction.payoutId || t('common.notSet')"
        >
          <template v-if="transaction.payoutId" #append>
            <AdminCopyButton :value="transaction.payoutId" />
          </template>
        </v-list-item>
        <v-list-item
          :title="t('givingDrawer.transaction.availableOn')"
          :subtitle="dateTime(transaction.availableOn)"
        />
        <v-list-item
          :title="t('givingDrawer.transaction.dispute')"
          :subtitle="
            transaction.disputeId
              ? `${transaction.disputeId} · ${label('disputeStatus', transaction.disputeStatus)}`
              : label('disputeStatus', transaction.disputeStatus)
          "
        />
        <v-list-item
          :title="t('givingDrawer.transaction.disputed')"
          :subtitle="dollars(transaction.disputedAmountCents)"
        />
        <v-list-item :title="t('givingDrawer.provider')" :subtitle="label('provider', transaction.provider)" />
        <v-list-item
          :title="t('givingDrawer.transaction.providerTransactionId')"
          :subtitle="transaction.providerTransactionId || t('common.notSet')"
        >
          <template v-if="transaction.providerTransactionId" #append>
            <AdminCopyButton :value="transaction.providerTransactionId" />
          </template>
        </v-list-item>
        <v-list-item
          :title="t('givingDrawer.transaction.checkoutSessionId')"
          :subtitle="
            transaction.providerCheckoutSessionId || t('common.notSet')
          "
        >
          <template v-if="transaction.providerCheckoutSessionId" #append>
            <AdminCopyButton :value="transaction.providerCheckoutSessionId" />
          </template>
        </v-list-item>
        <v-list-item :title="t('givingDrawer.transaction.given')" :subtitle="dateTime(transaction.givenAt)" />
        <v-list-item :title="t('givingDrawer.transaction.created')" :subtitle="dateTime(transaction.createdAt)" />
      </v-list>
    </div>
  </AdminResponsiveDrawer>
</template>
