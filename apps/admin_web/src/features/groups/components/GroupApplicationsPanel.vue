<script setup lang="ts">
import type { GroupApplication } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminSection from "@/core/ui/AdminSection.vue";

import GroupPanelState from "./GroupPanelState.vue";

/** Who asked to join and waits for an answer; nothing when nobody does. */
defineProps<{
  applications: GroupApplication[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  reviewPending: boolean;
  canManage: boolean;
}>();

const emit = defineEmits<{
  retry: [];
  review: [
    applicationId: string,
    status: "approved" | "declined"
  ];
}>();

const { t } = useI18n();
</script>

<template>
  <GroupPanelState
    :pending="pending"
    :error-message="errorMessage"
    :refresh-error-message="refreshErrorMessage"
    :command-error-message="commandErrorMessage"
    @retry="emit('retry')"
  >
    <AdminSection
      v-if="applications.length"
      class="pa-4"
      :level="3"
      :title="t('groups.waiting')"
    >
    <ul class="group-applications">
      <li
        v-for="application in applications"
        :key="application.id"
        class="group-applications__row"
      >
        <div class="group-applications__copy">
          <div class="font-weight-medium">{{ application.memberDisplayName }}</div>
          <div class="group-applications__meta">{{ application.memberEmail }}</div>
          <div v-if="application.note" class="group-applications__note">
            {{ application.note }}
          </div>
        </div>
        <div class="group-applications__end">
          <template v-if="canManage">
            <v-btn
              size="small"
              variant="outlined"
              :disabled="reviewPending"
              :loading="reviewPending"
              @click="emit('review', application.id, 'approved')"
            >
              {{ t("Approve") }}
            </v-btn>
            <v-btn
              size="small"
              variant="text"
              :disabled="reviewPending"
              @click="emit('review', application.id, 'declined')"
            >
              {{ t("Decline") }}
            </v-btn>
          </template>
        </div>
      </li>
    </ul>
    <AdminLoadMore :pages="pages" />
    </AdminSection>
  </GroupPanelState>
</template>

<style scoped>
.group-applications {
  margin: 0;
  padding: 0;
  list-style: none;
}

.group-applications__row {
  display: flex;
  min-width: 0;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-lg);
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.group-applications__row + .group-applications__row {
  border-top: 1px solid var(--mbc-line);
}

.group-applications__copy {
  min-width: 0;
}

.group-applications__meta,
.group-applications__note {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  overflow-wrap: anywhere;
}

.group-applications__end {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
}

/* Phones: the status and actions move under the text. */
@media (max-width: 600px) {
  .group-applications__row {
    align-items: stretch;
    flex-direction: column;
    gap: var(--mbc-space-sm);
  }

  .group-applications__end {
    justify-content: flex-start;
  }
}
</style>
