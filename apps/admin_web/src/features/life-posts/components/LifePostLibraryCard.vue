<script setup lang="ts">
import type { LifePost, LifePostStatus } from "@mbc/api-contracts";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";

import type { LifePostLibraryFilterForm } from "../life_post_library_models";
import {
  lifeLabel,
  lifePostAudienceLine,
  lifePostRegistrationCount
} from "../life_post_presenters";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import LifePostLibraryFilters from "./LifePostLibraryFilters.vue";

// Five columns fit at 1280: who sees a post and its priority sit under the
// title; when it was last updated is in the post's drawer.
defineProps<{
  filters: LifePostLibraryFilterForm;
  filterState: AdminFilterBarState;
  posts: LifePost[];
  pending: boolean;
  error: unknown;
  refreshError: unknown;
  statusColor: (status: LifePostStatus) => string;
  formatSchedule: (post: LifePost) => string;
}>();

const emit = defineEmits<{
  open: [post: LifePost];
  retry: [];
}>();

const { t } = useI18n();
</script>

<template>
  <v-card class="mt-6">
    <div class="pa-5">
      <AdminPanelHeader
        class="mb-4"
        :title="t('life.queueTitle')"
        :subtitle="t('life.queueSubtitle')"
      >
        <template #actions>
          <AdminShownCount :count="posts.length" />
        </template>
      </AdminPanelHeader>
      <LifePostLibraryFilters :filters="filters" :filter-state="filterState" />
    </div>
    <v-divider />
    <v-progress-linear v-if="pending" indeterminate color="primary" />
    <AdminRetryAlert
      v-else-if="error"
      :message="formatApiErrorMessage(error, t)"
      :retry-label="t('Retry')"
      class="ma-4"
      @retry="emit('retry')"
    />
    <template v-else>
      <AdminRetryAlert
        :message="refreshError
          ? `${t('life.refreshFailed')} ${formatApiErrorMessage(refreshError, t)}`
          : ''"
        :retry-label="t('Retry')"
        type="warning"
        button-color="warning"
        class="ma-4"
        @retry="emit('retry')"
      />
      <v-empty-state
        v-if="posts.length === 0"
        icon="mdi-post-outline"
        :title="t('life.noPosts')"
      />
      <AdminResponsiveTable v-if="posts.length > 0">
        <template #desktop>
          <v-table hover>
            <thead>
              <tr>
                <th>{{ t("lifePage.column.title") }}</th>
                <th>{{ t("lifePage.column.type") }}</th>
                <th>{{ t("lifePage.column.when") }}</th>
                <th>{{ t("lifePage.column.status") }}</th>
                <th>{{ t("lifePage.column.registrations") }}</th>
              </tr>
            </thead>
            <tbody>
              <AdminTableActionRow
                v-for="post in posts"
                :key="post.id"
                @activate="emit('open', post)"
              >
                <td class="life-post-title-cell">
                  <div class="font-weight-bold">{{ post.title }}</div>
                  <div class="text-caption text-medium-emphasis">
                    {{ lifePostAudienceLine(post, t) }}
                  </div>
                </td>
                <td class="text-no-wrap">{{ lifeLabel(t, "type", post.type) }}</td>
                <td>{{ formatSchedule(post) }}</td>
                <td>
                  <v-chip
                    size="small"
                    :color="statusColor(post.status)"
                    variant="tonal"
                  >
                    {{ lifeLabel(t, "status", post.status) }}
                  </v-chip>
                </td>
                <td
                  class="admin-tabular text-no-wrap"
                  :class="{ 'text-medium-emphasis': !post.registrationEnabled }"
                >
                  {{ lifePostRegistrationCount(post, t) }}
                </td>
              </AdminTableActionRow>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div>
            <AdminMobileRecord
              v-for="post in posts"
              :key="post.id"
              wrap
              @activate="emit('open', post)"
            >
              <strong>{{ post.title }}</strong>
              <span>
                {{ lifeLabel(t, "type", post.type) }} · {{ formatSchedule(post) }}
              </span>
              <span>{{ lifePostAudienceLine(post, t) }}</span>
              <span v-if="post.registrationEnabled">
                {{
                  t("lifePage.registrationsLine").replace(
                    "{count}",
                    lifePostRegistrationCount(post, t)
                  )
                }}
              </span>
              <template #trailing>
                <v-chip
                  size="small"
                  :color="statusColor(post.status)"
                  variant="tonal"
                >
                  {{ lifeLabel(t, "status", post.status) }}
                </v-chip>
              </template>
            </AdminMobileRecord>
          </div>
        </template>
      </AdminResponsiveTable>
    </template>
  </v-card>
</template>

<style scoped>
.life-post-title-cell {
  min-width: 220px;
}
</style>
