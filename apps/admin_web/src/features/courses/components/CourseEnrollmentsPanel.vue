<script setup lang="ts">
import type {
  Course,
  CourseEnrollment,
  CourseEnrollmentStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import CourseEnrollmentActions from "./CourseEnrollmentActions.vue";
import { courseLabel, courseLabelItems } from "../course_presenters";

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
  <v-card-text>
    <AdminFilterBar class="mb-2" :state="filterState">
      <template #heading>
        <div class="text-subtitle-2">{{ t("Enrollments") }}</div>
      </template>
      <template #search>
        <v-text-field
          v-model="enrollmentQuery"
          :label="t('Search enrollments')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          hide-details
        />
      </template>
      <v-select
        v-model="enrollmentStatus"
        class="admin-filter-control"
        :items="
          courseLabelItems(
            t,
            'enrollmentStatus',
            ['submitted', 'enrolled', 'waitlisted', 'cancelled', 'completed'],
            t('common.all')
          )
        "
        :label="t('Status')"
        density="compact"
        variant="outlined"
        hide-details
      />
    </AdminFilterBar>
    <v-alert
      v-if="errorMessage || refreshErrorMessage"
      :type="errorMessage ? 'error' : 'warning'"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      <div class="d-flex align-center justify-space-between ga-3">
        <span>{{ errorMessage || refreshErrorMessage }}</span>
        <v-btn size="small" variant="tonal" @click="$emit('refresh')">
          {{ t("Retry") }}
        </v-btn>
      </div>
    </v-alert>
    <v-alert
      v-if="commandErrorMessage"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ commandErrorMessage }}
    </v-alert>
    <v-progress-linear
      v-if="pending"
      indeterminate
      color="primary"
      class="mb-2"
    />
    <AdminResponsiveTable v-if="!errorMessage">
      <template #desktop>
        <v-table density="compact" hover>
          <thead>
            <tr>
              <th>{{ t("Member") }}</th>
              <th>{{ t("Status") }}</th>
              <th>{{ t("Progress") }}</th>
              <th class="text-right">{{ t("common.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!pending && enrollments.length === 0">
              <td colspan="4" class="text-medium-emphasis py-4">
                {{ t("No enrollments match the current filters.") }}
              </td>
            </tr>
            <tr v-for="enrollment in enrollments" :key="enrollment.id">
              <td>
                <div class="font-weight-medium">{{ enrollment.memberDisplayName }}</div>
                <div class="text-caption text-medium-emphasis">{{ enrollment.memberEmail }}</div>
              </td>
              <td>{{ courseLabel(t, "enrollmentStatus", enrollment.status) }}</td>
              <td>{{ enrollment.completedLessonCount }}/{{ course.lessonCount }}</td>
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
        <div v-if="!pending && enrollments.length === 0" class="text-medium-emphasis py-4">
          {{ t("No enrollments match the current filters.") }}
        </div>
        <AdminMobileDataRow v-for="enrollment in enrollments" :key="enrollment.id">
          <strong>{{ enrollment.memberDisplayName }}</strong>
          <span>{{ enrollment.memberEmail }}</span>
          <template #trailing>
            <v-chip size="small">{{ courseLabel(t, "enrollmentStatus", enrollment.status) }}</v-chip>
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
      </template>
    </AdminResponsiveTable>
  </v-card-text>
</template>
