<script setup lang="ts">
import type { GivingTransaction } from "@mbc/api-contracts";
import { ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { givingStatusTone, type GivingLabelGroup } from "../giving_presenters";

const props = defineProps<{
  transaction: GivingTransaction | null;
  /** Whether this admin can mark this gift reviewed now. */
  canReview: boolean;
  isReviewing: boolean;
  reviewError: string;
  dollars: (amountCents: number | undefined) => string;
  dateTime: (value: string | null | undefined) => string;
  fundName: (fundId: string | null) => string;
  label: (group: GivingLabelGroup, value: string) => string;
}>();

const drawer = defineModel<boolean>({ required: true });
const { t } = useI18n();
defineEmits<{ review: [] }>();

const confirming = ref(false);
// What is confirmed is what was on screen when the question was asked.
watch([drawer, () => props.transaction], () => (confirming.value = false));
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
          <AdminStatusBadge
            :label="label('transactionStatus', transaction.status)"
            :tone="givingStatusTone(transaction.status)"
          />
        </template>
      </AdminDrawerHeader>

      <div class="giving-drawer-figure mt-5">
        <div class="giving-drawer-figure__label">
          {{ t("givingDrawer.transaction.amount") }}
        </div>
        <div class="giving-drawer-figure__value admin-tabular">
          {{ dollars(transaction.amountCents) }}
        </div>
      </div>

      <v-alert
        v-if="transaction.reconciliationStatus === 'needs_review'"
        class="mt-4"
        type="warning"
        variant="tonal"
      >
        {{ t("givingDrawer.review.needed") }}
        <div v-if="canReview || isReviewing" class="mt-3">
          <v-btn
            size="small"
            variant="outlined"
            :loading="isReviewing"
            @click="confirming = true"
          >
            {{ t("givingDrawer.review.mark") }}
          </v-btn>
        </div>
      </v-alert>
      <v-alert v-if="reviewError" class="mt-4" type="error" variant="tonal">
        {{ reviewError }}
      </v-alert>

      <v-list class="detail-list mt-4" density="compact">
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
          v-if="transaction.donorAddress"
          :title="t('givingDrawer.transaction.donorAddress')"
          :subtitle="transaction.donorAddress"
        >
          <template #append>
            <AdminCopyButton :value="transaction.donorAddress" />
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
          v-if="transaction.reviewedAt"
          :title="t('givingDrawer.review.by')"
          :subtitle="`${transaction.reviewedByName} · ${dateTime(transaction.reviewedAt)}`"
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

  <AdminConfirmDialog
    v-model="confirming"
    :title="t('givingDrawer.review.confirmTitle')"
    :message="t('givingDrawer.review.confirmMessage')"
    :confirm-label="t('givingDrawer.review.mark')"
    :cancel-label="t('common.cancel')"
    icon="mdi-check-circle-outline"
    @confirm="
      confirming = false;
      $emit('review');
    "
  />
</template>

<style scoped>
/* Details read as a label in the caption size over its value, with a
   hairline between rows. */
.detail-list {
  padding: 0;
  background: transparent;
}

.detail-list :deep(.v-list-item) {
  min-height: 0;
  padding: var(--mbc-space-sm) 0;
  border-radius: 0;
}

.detail-list :deep(.v-list-item + .v-list-item) {
  border-top: 1px solid var(--mbc-line);
}

.detail-list :deep(.v-list-item-title) {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  font-weight: 500;
}

.detail-list :deep(.v-list-item-subtitle) {
  margin-top: 2px;
  color: var(--mbc-text);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  opacity: 1;
  overflow-wrap: anywhere;
  white-space: normal;
  -webkit-line-clamp: unset;
}

/* The gift's amount on an inset group above its details. */
.giving-drawer-figure {
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.giving-drawer-figure__label {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.giving-drawer-figure__value {
  margin-top: 2px;
  font-size: var(--mbc-size-title);
  line-height: var(--mbc-leading-title);
  font-weight: var(--mbc-weight-title);
}
</style>
