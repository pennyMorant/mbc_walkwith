<script setup lang="ts">
import type { LifePost } from "@mbc/api-contracts";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";

import type { LifePostLibraryFilterForm } from "../life_post_library_models";
import {
  lifeLabel,
  lifePostAudienceLine,
  lifePostRegistrationCount,
  lifePostStatusTone
} from "../life_post_presenters";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";
import LifePostLibraryFilters from "./LifePostLibraryFilters.vue";

// Five columns fit at 1280: who sees a post and its priority sit under the
// title; when it was last updated is in the post's drawer.
defineProps<{
  filters: LifePostLibraryFilterForm;
  filterState: AdminFilterBarState;
  posts: LifePost[];
  pages: ListPages;
  pending: boolean;
  error: unknown;
  refreshError: unknown;
  formatSchedule: (post: LifePost) => string;
}>();

const emit = defineEmits<{
  open: [post: LifePost];
  retry: [];
}>();

const { t } = useI18n();
</script>

<template>
  <AdminSection
    class="mt-6"
    :title="t('life.queueTitle')"
    :description="t('life.queueSubtitle')"
  >
    <v-card>
      <LifePostLibraryFilters class="pa-4" :filters="filters" :filter-state="filterState">
        <template #meta>
          <AdminShownCount :count="posts.length" :more="pages.more" />
        </template>
      </LifePostLibraryFilters>
      <v-divider />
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
      <AdminDataState
        :pending="pending"
        :error-message="error ? formatApiErrorMessage(error, t) : ''"
        :empty="posts.length === 0"
        :empty-title="emptyListText(t, filterState, 'life.noPosts', 'empty.lifePosts')"
        empty-icon="mdi-post-outline"
        :retry-label="t('Retry')"
        @retry="emit('retry')"
      >
        <AdminResponsiveTable>
          <template #desktop>
            <v-table hover>
              <thead>
                <tr>
                  <th>{{ t("lifePage.column.title") }}</th>
                  <th>{{ t("lifePage.column.type") }}</th>
                  <th>{{ t("lifePage.column.when") }}</th>
                  <th>{{ t("lifePage.column.status") }}</th>
                  <th class="text-end">{{ t("lifePage.column.registrations") }}</th>
                </tr>
              </thead>
              <tbody>
                <AdminTableActionRow
                  v-for="post in posts"
                  :key="post.id"
                  @activate="emit('open', post)"
                >
                  <td class="life-post-title-cell">
                    <div class="font-weight-medium">{{ post.title }}</div>
                    <div class="text-caption text-medium-emphasis">
                      {{ lifePostAudienceLine(post, t) }}
                    </div>
                  </td>
                  <td class="text-no-wrap">{{ lifeLabel(t, "type", post.type) }}</td>
                  <td>{{ formatSchedule(post) }}</td>
                  <td>
                    <AdminStatusBadge
                      :label="lifeLabel(t, 'status', post.status)"
                      :tone="lifePostStatusTone(post.status)"
                    />
                  </td>
                  <td
                    class="admin-num text-no-wrap"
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
                  <div>
                    <AdminStatusBadge
                      :label="lifeLabel(t, 'status', post.status)"
                      :tone="lifePostStatusTone(post.status)"
                    />
                  </div>
                </template>
              </AdminMobileRecord>
            </div>
          </template>
        </AdminResponsiveTable>
        <AdminLoadMore :pages="pages" />
      </AdminDataState>
    </v-card>
  </AdminSection>
</template>

<style scoped>
.life-post-title-cell {
  min-width: 220px;
}
</style>
