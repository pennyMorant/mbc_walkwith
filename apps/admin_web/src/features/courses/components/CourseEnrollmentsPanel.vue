<script setup lang="ts">
import type {
  Course,
  CourseEnrollment,
  CourseEnrollmentStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";

import CourseEnrollmentActions from "./CourseEnrollmentActions.vue";
import {
  courseEnrollmentStatusTone,
  courseLabel,
  courseLabelItems
} from "../course_presenters";

const enrollmentStatus = defineModel<CourseEnrollmentStatus | "">(
  "enrollmentStatus",
  { required: true }
);
const enrollmentQuery = defineModel<string>("enrollmentQuery", {
  required: true
});
defineProps<{
  filterState: AdminFilterBarState;
  course: Course;
  enrollments: CourseEnrollment[];
  pages: ListPages;
  canManage: boolean;
  pending: boolean;
  mutationPending: boolean;
  pendingEnrollmentId: string | null;
  pendingEnrollmentStatus: CourseEnrollmentStatus | null;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
}>();
defineEmits<{
  refresh: [];
  advanceProgress: [enrollment: CourseEnrollment];
  updateStatus: [
    enrollment: CourseEnrollment,
    status: CourseEnrollmentStatus
  ];
}>();

const { t } = useI18n();
</script>

<template>
  <div>
    <AdminFilterBar class="pa-4" :state="filterState">
      <template #heading>
        <h3 class="section-heading ma-0">{{ t("Enrollments") }}</h3>
      </template>
      <template #search>
        <v-text-field
          v-model="enrollmentQuery"
          :placeholder="t('Search enrollments')"
          :aria-label="t('Search enrollments')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          hide-details
        />
      </template>
      <AdminFilterSelect
        v-model="enrollmentStatus"
        :items="
          courseLabelItems(
            t,
            'enrollmentStatus',
            ['submitted', 'enrolled', 'waitlisted', 'cancelled', 'completed'],
            t('common.all')
          )
        "
        :label="t('Status')"
      />
    </AdminFilterBar>
    <v-divider />
    <v-alert
      v-if="errorMessage || refreshErrorMessage"
      :type="errorMessage ? 'error' : 'warning'"
      variant="tonal"
      density="compact"
      class="ma-4"
    >
      <div class="d-flex align-center justify-space-between ga-3">
        <span>{{ errorMessage || refreshErrorMessage }}</span>
        <v-btn size="small" variant="text" @click="$emit('refresh')">
          {{ t("Retry") }}
        </v-btn>
      </div>
    </v-alert>
    <v-alert
      v-if="commandErrorMessage"
      type="error"
      variant="tonal"
      density="compact"
      class="ma-4"
    >
      {{ commandErrorMessage }}
    </v-alert>
    <v-progress-linear v-if="pending" indeterminate color="primary" />
    <AdminResponsiveTable v-if="!errorMessage">
      <template #desktop>
        <v-table density="comfortable">
          <thead>
            <tr>
              <th>{{ t("Member") }}</th>
              <th>{{ t("Status") }}</th>
              <th class="text-right">{{ t("Progress") }}</th>
              <th class="text-right">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!pending && enrollments.length === 0">
              <td colspan="4" class="text-medium-emphasis py-4">
                {{ emptyListText(t, filterState, "No enrollments match the current filters.", "empty.enrollments") }}
              </td>
            </tr>
            <tr v-for="enrollment in enrollments" :key="enrollment.id">
              <td>
                <div class="font-weight-medium">{{ enrollment.memberDisplayName }}</div>
                <div class="text-caption text-medium-emphasis">{{ enrollment.memberEmail }}</div>
              </td>
              <td>
                <AdminStatusBadge
                  :label="courseLabel(t, 'enrollmentStatus', enrollment.status)"
                  :tone="courseEnrollmentStatusTone(enrollment.status)"
                />
              </td>
              <td class="text-right admin-tabular">
                {{ enrollment.completedLessonCount }}/{{ course.lessonCount }}
              </td>
              <td>
                <CourseEnrollmentActions
                  :enrollment="enrollment"
                  :lesson-count="course.lessonCount"
                  :can-manage="canManage"
                  :mutation-pending="mutationPending"
                  :pending-enrollment-id="pendingEnrollmentId"
                  :pending-enrollment-status="pendingEnrollmentStatus"
                  @advance-progress="$emit('advanceProgress', enrollment)"
                  @update-status="(status) => $emit('updateStatus', enrollment, status)"
                />
              </td>
            </tr>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div class="px-4">
          <div v-if="!pending && enrollments.length === 0" class="text-medium-emphasis py-4">
            {{ emptyListText(t, filterState, "No enrollments match the current filters.", "empty.enrollments") }}
          </div>
          <AdminMobileDataRow v-for="enrollment in enrollments" :key="enrollment.id">
            <span class="font-weight-medium">{{ enrollment.memberDisplayName }}</span>
            <span class="text-caption text-medium-emphasis">{{ enrollment.memberEmail }}</span>
            <template #trailing>
              <AdminStatusBadge
                :label="courseLabel(t, 'enrollmentStatus', enrollment.status)"
                :tone="courseEnrollmentStatusTone(enrollment.status)"
              />
            </template>
            <template #meta>
              <span>{{ t("Progress") }}: {{ enrollment.completedLessonCount }}/{{ course.lessonCount }}</span>
            </template>
            <template #actions>
              <CourseEnrollmentActions
                :enrollment="enrollment"
                :lesson-count="course.lessonCount"
                :can-manage="canManage"
                :mutation-pending="mutationPending"
                :pending-enrollment-id="pendingEnrollmentId"
                :pending-enrollment-status="pendingEnrollmentStatus"
                @advance-progress="$emit('advanceProgress', enrollment)"
                @update-status="(status) => $emit('updateStatus', enrollment, status)"
              />
            </template>
          </AdminMobileDataRow>
        </div>
      </template>
    </AdminResponsiveTable>
    <AdminLoadMore :pages="pages" />
  </div>
</template>
