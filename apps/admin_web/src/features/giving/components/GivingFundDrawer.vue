<script setup lang="ts">
import type { GivingFund } from "@mbc/api-contracts";
import { computed, nextTick, watch } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmDialog from "@/core/ui/AdminConfirmDialog.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";

import { givingLabel } from "../giving_presenters";

const props = defineProps<{
  fund: GivingFund | null;
  canManage: boolean;
  canSave: boolean;
  codeValid: boolean;
  dollars: (amountCents: number | undefined) => string;
  error: unknown;
  form: {
    code: string;
    name: string;
    description: string;
    status: GivingFund["status"];
    targetAmountDollars: string;
    sort: number;
  };
  isSaving: boolean;
  save: () => void;
}>();

const drawer = defineModel<boolean>({ required: true });
const { t } = useI18n();

const dirtyGuard = useDrawerDirtyGuard(() => props.form);

watch(
  [drawer, () => props.fund?.id],
  async ([open]) => {
    if (open) {
      await nextTick();
      dirtyGuard.markClean();
    }
  }
);

watch(
  () => props.isSaving,
  async (saving, prevSaving) => {
    if (prevSaving && !saving && !props.error && drawer.value) {
      await nextTick();
      dirtyGuard.markClean();
    }
  }
);

function handleDrawerUpdate(open: boolean) {
  if (!open) {
    dirtyGuard.requestClose(() => {
      drawer.value = false;
    });
    return;
  }
  drawer.value = true;
}

const statusItems = computed(() =>
  ["draft", "active", "paused", "archived"].map((status) => ({
    title: givingLabel(t, "fundStatus", status),
    value: status
  }))
);
</script>

<template>
  <AdminResponsiveDrawer :model-value="drawer" :desktop-width="560" @update:model-value="handleDrawerUpdate">
    <v-form class="giving-fund-drawer" @submit.prevent="save">
      <AdminDrawerHeader
        :title="fund ? fund.name : t('givingDrawer.fund.new')"
        :subtitle="
          fund
            ? fund.description || fund.code
            : t('givingDrawer.fund.newSubtitle')
        "
        :close-label="t('common.close')"
        @close="handleDrawerUpdate(false)"
      />

      <dl v-if="fund" class="giving-fund-drawer__figures">
        <div>
          <dt>{{ t("Status") }}</dt>
          <dd>{{ givingLabel(t, "fundStatus", fund.status) }}</dd>
        </div>
        <div>
          <dt>{{ t("givingDrawer.fund.total") }}</dt>
          <dd class="admin-tabular">{{ dollars(fund.totalAmountCents) }}</dd>
        </div>
        <div>
          <dt>{{ t("givingDrawer.fund.transactions") }}</dt>
          <dd class="admin-tabular">{{ fund.transactionCount }}</dd>
        </div>
        <div>
          <dt>{{ t("givingDrawer.fund.target") }}</dt>
          <dd class="admin-tabular">
            {{
              fund.targetAmountCents == null
                ? t("common.notSet")
                : dollars(fund.targetAmountCents)
            }}
          </dd>
        </div>
      </dl>

      <div class="giving-fund-drawer__fields">
        <v-text-field
          v-model="form.name"
          :disabled="!canManage || isSaving"
          :label="t('Name')"
          density="comfortable"
          variant="outlined"
        />
        <v-text-field
          v-model="form.code"
          :disabled="fund !== null || !canManage || isSaving"
          :error-messages="
            form.code.trim() && !codeValid
              ? [t('Fund code must use lowercase letters, numbers, hyphens, or underscores.')]
              : []
          "
          :label="t('givingDrawer.fund.code')"
          density="comfortable"
          variant="outlined"
        />
        <v-textarea
          v-model="form.description"
          class="giving-fund-drawer__wide"
          :disabled="!canManage || isSaving"
          :label="t('Description')"
          density="comfortable"
          rows="3"
          variant="outlined"
        />
        <v-select
          v-model="form.status"
          :disabled="!canManage || isSaving"
          :items="statusItems"
          :label="t('Status')"
          density="comfortable"
          variant="outlined"
        />
        <v-text-field
          v-model="form.targetAmountDollars"
          :disabled="!canManage || isSaving"
          :label="t('givingDrawer.fund.targetAmount')"
          density="comfortable"
          inputmode="decimal"
          variant="outlined"
        />
        <v-text-field
          v-model.number="form.sort"
          :disabled="!canManage || isSaving"
          :label="t('common.sort')"
          density="comfortable"
          min="0"
          type="number"
          variant="outlined"
        />
      </div>

      <v-alert v-if="error" class="mb-4" type="error" variant="tonal">
        {{ formatApiErrorMessage(error, t) }}
      </v-alert>

      <div class="admin-drawer-footer giving-fund-drawer__footer">
        <v-btn variant="text" :disabled="isSaving" @click="handleDrawerUpdate(false)">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn
          v-if="canManage"
          color="primary"
          type="submit"
          :disabled="!canSave"
          :loading="isSaving"
        >
          {{ t("common.save") }}
        </v-btn>
      </div>
    </v-form>
  </AdminResponsiveDrawer>
  <AdminConfirmDialog
    v-model="dirtyGuard.confirmOpen.value"
    :title="t('action.unsavedTitle')"
    :message="t('action.unsavedMessage')"
    :confirm-label="t('action.discard')"
    :cancel-label="t('action.keepEditing')"
    confirm-color="warning"
    @confirm="dirtyGuard.confirmDiscard"
    @cancel="dirtyGuard.cancelDiscard"
  />
</template>

<style scoped>
/* The drawer fills its height so Cancel and Save sit at the bottom. */
.giving-fund-drawer {
  display: flex;
  min-height: 100%;
  flex-direction: column;
  padding: var(--mbc-space-xl) var(--mbc-space-xl) 0;
}

.giving-fund-drawer__figures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--mbc-space-md) var(--mbc-space-lg);
  margin: var(--mbc-space-xl) 0 0;
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.giving-fund-drawer__figures dt {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.giving-fund-drawer__figures dd {
  margin: 2px 0 0;
  font-weight: 600;
}

/* Short fields two to a row; the description takes the full row. */
.giving-fund-drawer__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--mbc-space-md);
  margin-top: var(--mbc-space-xl);
}

.giving-fund-drawer__wide {
  grid-column: 1 / -1;
}

.giving-fund-drawer__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
  margin: auto calc(-1 * var(--mbc-space-xl)) 0;
  padding: var(--mbc-space-md) var(--mbc-space-xl) var(--mbc-space-lg);
}

@media (max-width: 599px) {
  .giving-fund-drawer {
    padding-inline: var(--mbc-space-lg);
  }

  .giving-fund-drawer__fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .giving-fund-drawer__footer {
    margin-inline: calc(-1 * var(--mbc-space-lg));
    padding-inline: var(--mbc-space-lg);
  }
}
</style>
