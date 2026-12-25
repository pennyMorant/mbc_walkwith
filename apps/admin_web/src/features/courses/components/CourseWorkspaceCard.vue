<script setup lang="ts">
import type {
  Course,
  CourseEnrollment,
  CourseEnrollmentStatus,
  CourseLesson,
  CourseLessonStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import CourseEnrollmentsPanel from "./CourseEnrollmentsPanel.vue";
import CourseLessonsPanel, { type LessonForm } from "./CourseLessonsPanel.vue";

const lessonForm = defineModel<LessonForm>("lessonForm", { required: true });
const enrollmentStatus = defineModel<CourseEnrollmentStatus | "">(
  "enrollmentStatus",
  { required: true }
);
const enrollmentQuery = defineModel<string>("enrollmentQuery", {
  required: true
});

defineProps<{
  enrollmentFilterState: AdminFilterBarState;
  course: Course | null;
  lessons: CourseLesson[];
  enrollments: CourseEnrollment[];
  enrollmentPages: ListPages;
  canManage: boolean;
  lessonErrors: FormErrors<"title">;
  lessonsPending: boolean;
  enrollmentsPending: boolean;
  lessonPending: boolean;
  lessonStatusPending: boolean;
  enrollmentPending: boolean;
  pendingEnrollmentId: string | null;
  pendingEnrollmentStatus: CourseEnrollmentStatus | null;
  lessonsErrorMessage: string;
  lessonsRefreshErrorMessage: string;
  enrollmentsErrorMessage: string;
  enrollmentsRefreshErrorMessage: string;
  lessonMutationErrorMessage: string;
  enrollmentMutationErrorMessage: string;
}>();

defineEmits<{
  createLesson: [];
  edit: [];
  retryLessons: [];
  updateLessonStatus: [lesson: CourseLesson, status: CourseLessonStatus];
  refreshEnrollments: [];
  advanceProgress: [enrollment: CourseEnrollment];
  updateEnrollmentStatus: [
    enrollment: CourseEnrollment,
    status: CourseEnrollmentStatus
  ];
}>();

const { t } = useI18n();
</script>

<template>
  <v-card>
    <div class="px-4 pt-5 pb-4">
      <AdminPanelHeader
        :title="course?.title || t('Course')"
        :subtitle="
          course
            ? `${course.scheduleText || t('common.notSet')} · ${course.location || t('common.notSet')}`
            : ''
        "
      >
        <template v-if="course && canManage" #actions>
          <v-btn
            icon
            size="small"
            density="comfortable"
            variant="text"
            class="text-medium-emphasis"
            :aria-label="t('Edit course')"
            :title="t('Edit course')"
            @click="$emit('edit')"
          >
            <v-icon icon="mdi-pencil-outline" size="18" />
          </v-btn>
        </template>
      </AdminPanelHeader>
    </div>
    <AdminDataState
      v-if="!course"
      :pending="false"
      error-message=""
      :empty="true"
      :empty-title="t('No course selected.')"
      empty-icon="mdi-school-outline"
    />
    <template v-else>
      <v-divider />
      <CourseLessonsPanel
        v-model:lesson-form="lessonForm"
        :lessons="lessons"
        :can-manage="canManage"
        :lesson-errors="lessonErrors"
        :lessons-pending="lessonsPending"
        :lesson-pending="lessonPending"
        :lesson-status-pending="lessonStatusPending"
        :error-message="lessonsErrorMessage"
        :refresh-error-message="lessonsRefreshErrorMessage"
        :command-error-message="lessonMutationErrorMessage"
        @create-lesson="$emit('createLesson')"
        @retry="$emit('retryLessons')"
        @update-lesson-status="
          (lesson, status) => $emit('updateLessonStatus', lesson, status)
        "
      />
      <v-divider />
      <CourseEnrollmentsPanel
        v-model:enrollment-status="enrollmentStatus"
        v-model:enrollment-query="enrollmentQuery"
        :course="course"
        :enrollments="enrollments"
        :pages="enrollmentPages"
        :can-manage="canManage"
        :pending="enrollmentsPending"
        :mutation-pending="enrollmentPending"
        :pending-enrollment-id="pendingEnrollmentId"
        :pending-enrollment-status="pendingEnrollmentStatus"
        :error-message="enrollmentsErrorMessage"
        :refresh-error-message="enrollmentsRefreshErrorMessage"
        :command-error-message="enrollmentMutationErrorMessage"
        :filter-state="enrollmentFilterState"
        @refresh="$emit('refreshEnrollments')"
        @advance-progress="(enrollment) => $emit('advanceProgress', enrollment)"
        @update-status="
          (enrollment, status) =>
            $emit('updateEnrollmentStatus', enrollment, status)
        "
      />
    </template>
  </v-card>
</template>
