<script setup lang="ts">
import type {
  SermonDiscussionGuide,
  SermonDiscussionResponse
} from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";

import { discussionGuideLabel, responseStatusTone } from "../sermon_discussion_guide_presenters";

type ResponseFilters = {
  userType: "member" | "external" | "";
};

defineProps<{
  hasMore: boolean;
  loadingMore: boolean;
  canManage: boolean;
  commandErrorMessage: string;
  errorMessage: string;
  refreshErrorMessage: string;
  filters: ResponseFilters;
  hidingResponseId: string | null;
  pending: boolean;
  fetching: boolean;
  responses: SermonDiscussionResponse[];
  selectedGuide: SermonDiscussionGuide | null;
  userTypeItems: unknown[];
  filterState: AdminFilterBarState;
}>();

defineEmits<{
  loadMore: [];
  hideResponse: [responseId: string];
  retry: [];
}>();

const { locale, t } = useI18n();
</script>

<template>
  <div>
    <AdminFilterBar :state="filterState">
      <template #heading>
        <div>
          <div class="section-heading">
            {{ t("Responses") }}
          </div>
          <div class="discussion-responses__description">
            {{
              selectedGuide
                ? selectedGuide.title
                : t("Select a discussion guide to review responses.")
            }}
          </div>
        </div>
      </template>
      <AdminFilterSelect
        v-model="filters.userType"
        :items="userTypeItems"
        :label="t('User type')"
        :disabled="!selectedGuide"
      />
    </AdminFilterBar>

    <v-empty-state
      v-if="!selectedGuide"
      class="mt-4"
      icon="mdi-message-text-outline"
      :title="t('No discussion guide selected.')"
    />

    <AdminRefreshAlert
      v-else
      class="mt-4"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />

    <AdminDataState
      v-if="selectedGuide"
      class="mt-4"
      :pending="(pending || fetching) && responses.length === 0"
      :error-message="responses.length === 0 ? errorMessage : ''"
      :empty="!fetching && !errorMessage && responses.length === 0"
      :empty-title="t('No responses match the current filters.')"
      empty-icon="mdi-message-text-off-outline"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear
        v-if="fetching && responses.length > 0"
        color="primary"
        indeterminate
      />
      <v-alert
        v-if="commandErrorMessage"
        type="error"
        variant="tonal"
        class="mb-4"
      >
        {{ commandErrorMessage }}
      </v-alert>
      <AdminResponsiveTable>
        <template #desktop>
          <v-table hover>
            <thead>
              <tr>
                <th>{{ t("User") }}</th>
                <th>{{ t("Question") }}</th>
                <th>{{ t("Response") }}</th>
                <th>{{ t("Status") }}</th>
                <th>{{ t("Created") }}</th>
                <th class="text-right">{{ t("common.actions") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="response in responses" :key="response.id">
                <td>
                  <div class="font-weight-medium">
                    {{ discussionGuideLabel(t, 'userType', response.userType) }}
                  </div>
                  <div class="text-caption text-medium-emphasis">
                    {{ response.userId }}
                  </div>
                </td>
                <td>{{ response.questionId || t("common.notSet") }}</td>
                <td class="response-cell">{{ response.content }}</td>
                <td>
                  <AdminStatusBadge
                    :label="discussionGuideLabel(t, 'responseStatus', response.status)"
                    :tone="responseStatusTone(response.status)"
                  />
                </td>
                <td class="text-no-wrap admin-tabular">
                  {{ formatAdminDateTime(response.createdAt, locale) }}
                </td>
                <td class="text-right">
                  <v-btn
                    v-if="canManage && response.status !== 'hidden'"
                    size="small"
                    variant="outlined"
                    :disabled="Boolean(hidingResponseId)"
                    :loading="hidingResponseId === response.id"
                    @click="$emit('hideResponse', response.id)"
                  >
                    {{ t("Hide") }}
                  </v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div class="discussion-response-list">
            <article
              v-for="response in responses"
              :key="response.id"
              class="discussion-response-record"
            >
              <div class="discussion-response-record__heading">
                <div>
                  <div class="font-weight-medium">{{ discussionGuideLabel(t, 'userType', response.userType) }}</div>
                  <div class="text-caption text-medium-emphasis">
                    {{ response.userId }}
                  </div>
                </div>
                <AdminStatusBadge
                  :label="discussionGuideLabel(t, 'responseStatus', response.status)"
                  :tone="responseStatusTone(response.status)"
                />
              </div>
              <div class="text-caption text-medium-emphasis mt-3">
                {{ t("Question") }} ·
                {{ response.questionId || t("common.notSet") }}
              </div>
              <div class="discussion-response-record__content mt-1">
                {{ response.content }}
              </div>
              <div class="discussion-response-record__footer mt-3">
                <span class="text-caption text-medium-emphasis">{{
                  formatAdminDateTime(response.createdAt, locale)
                }}</span>
                <v-btn
                  v-if="canManage && response.status !== 'hidden'"
                  size="small"
                  variant="outlined"
                  :disabled="Boolean(hidingResponseId)"
                  :loading="hidingResponseId === response.id"
                  @click="$emit('hideResponse', response.id)"
                >
                  {{ t("Hide") }}
                </v-btn>
              </div>
            </article>
          </div>
        </template>
      </AdminResponsiveTable>
      <AdminLoadMore
        :more="hasMore"
        :loading="loadingMore"
        @load="$emit('loadMore')"
      />
    </AdminDataState>
  </div>
</template>

<style scoped>
.response-cell {
  max-width: 360px;
  white-space: pre-wrap;
}
.discussion-responses__description {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}
.discussion-response-list {
  border-top: 1px solid var(--mbc-line);
}
.discussion-response-record {
  padding: var(--mbc-space-lg) 2px;
  border-bottom: 1px solid var(--mbc-line);
}
.discussion-response-record__heading,
.discussion-response-record__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
}
.discussion-response-record__content {
  line-height: var(--mbc-leading-body);
  white-space: pre-wrap;
}
</style>
