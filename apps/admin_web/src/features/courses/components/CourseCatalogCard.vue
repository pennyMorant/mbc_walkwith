<script setup lang="ts">
import type { Course } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";

import { courseLabel, courseStatusTone } from "../course_presenters";

const query = defineModel<string>("query", { required: true });
const status = defineModel<string>("status", { required: true });
const visibility = defineModel<string>("visibility", { required: true });

defineProps<{
  courses: Course[];
  pages: ListPages;
  errorMessage: string;
  filterState: AdminFilterBarState;
  refreshErrorMessage: string;
  pending: boolean;
  selectedCourseId: string | null;
  statusItems: Array<{ title: string; value: string }>;
  visibilityItems: Array<{ title: string; value: string }>;
}>();

defineEmits<{
  retry: [];
  select: [course: Course];
}>();

const { t } = useI18n();
</script>

<template>
  <v-card>
    <AdminFilterBar class="pa-4" :state="filterState">
      <template #search>
        <v-text-field
          v-model="query"
          :placeholder="t('Search')"
          :aria-label="t('Search')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          hide-details
        />
      </template>
      <AdminFilterSelect v-model="status" :label="t('Status')" :items="statusItems" />
      <AdminFilterSelect
        v-model="visibility"
        :label="t('Visibility')"
        :items="visibilityItems"
      />
    </AdminFilterBar>
    <v-divider />
    <AdminRetryAlert
      :message="refreshErrorMessage ? `${t('courses.refreshFailed')} ${refreshErrorMessage}` : ''"
      :retry-label="t('Retry')"
      type="warning"
      button-color="warning"
      class="ma-4"
      @retry="$emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="courses.length === 0"
      :empty-title="emptyListText(t, filterState, 'No courses match the current filters.', 'empty.courses')"
      empty-icon="mdi-school-outline"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-list class="course-catalog py-0" lines="two">
        <v-list-item
          v-for="course in courses"
          :key="course.id"
          class="course-catalog__item"
          rounded="0"
          :active="selectedCourseId === course.id"
          @click="$emit('select', course)"
        >
          <v-list-item-title class="font-weight-medium">{{ course.title }}</v-list-item-title>
          <v-list-item-subtitle>
            {{ course.teacherName || t("common.notSet") }} ·
            {{ course.scheduleText || t("common.notSet") }}
          </v-list-item-subtitle>
          <template #append>
            <div class="d-flex align-center ga-3">
              <span class="text-caption text-medium-emphasis admin-tabular">
                {{ course.enrolledCount }}/{{ course.capacity ?? "∞" }}
              </span>
              <AdminStatusBadge
                :label="courseLabel(t, 'status', course.status)"
                :tone="courseStatusTone(course.status)"
              />
            </div>
          </template>
        </v-list-item>
      </v-list>
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </v-card>
</template>

<style scoped>
/* Rows sit edge to edge with a hairline between them, text on the filter bar's edge. */
.course-catalog__item + .course-catalog__item {
  border-top: 1px solid var(--mbc-line);
}
</style>
