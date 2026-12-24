<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminCatalogFilters from "@/core/ui/AdminCatalogFilters.vue";

import CourseCatalogCard from "../components/CourseCatalogCard.vue";
import CourseEditorDrawer from "../components/CourseEditorDrawer.vue";
import CourseWorkspaceCard from "../components/CourseWorkspaceCard.vue";
import { useCoursePageController } from "../composables/use_course_page_controller";
import { codeLabelItems } from "@/core/i18n/code_labels";
import { courseLabelItems } from "../course_presenters";

const {
  advanceProgress,
  canCreateLesson,
  canManage,
  canSave,
  courseFilterState,
  courseStatusOptions,
  courseMutationErrorMessage,
  courses,
  coursesQuery,
  createLesson,
  drawer,
  enrollmentFilterState,
  enrollmentFilters,
  refreshEnrollments,
  enrollmentMutationErrorMessage,
  enrollmentMutation,
  pendingEnrollmentId,
  pendingEnrollmentStatus,
  enrollments,
  enrollmentsErrorMessage,
  enrollmentsQuery,
  enrollmentsRefreshErrorMessage,
  filters,
  form,
  lessonForm,
  lessonMutationErrorMessage,
  lessonMutation,
  lessons,
  lessonsErrorMessage,
  lessonsQuery,
  lessonsRefreshErrorMessage,
  lessonStatusMutation,
  listErrorMessage,
  listRefreshErrorMessage,
  newCourse,
  saveCourse,
  saveMutation,
  refreshCourses,
  selectedCourse,
  selectCourse,
  t,
  updateEnrollmentStatus,
  updateLessonStatus
} = useCoursePageController();
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('Courses')"
      :subtitle="t('Manage classes, lessons, enrollments, and learning progress.')"
    >
      <template #actions>
        <v-btn
          v-if="canManage"
          color="primary"
          prepend-icon="mdi-plus"
          @click="newCourse"
        >
          {{ t("New course") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <AdminCatalogFilters
      v-model:query="filters.query"
      v-model:status="filters.status"
      v-model:visibility="filters.visibility"
      :status-items="courseLabelItems(t, 'status', courseStatusOptions, t('common.all'))"
      :visibility-items="codeLabelItems(t, 'visibilityLabel', ['public', 'members', 'private'], t('common.all'))"
      :filter-state="courseFilterState"
    />

    <v-row class="mt-2" dense>
      <v-col cols="12" lg="5">
        <CourseCatalogCard
          :courses="courses"
          :error-message="listErrorMessage"
          :refresh-error-message="listRefreshErrorMessage"
          :pending="coursesQuery.isPending.value"
          :selected-course-id="selectedCourse?.id ?? null"
          @retry="refreshCourses"
          @select="selectCourse"
        />
      </v-col>

      <v-col cols="12" lg="7">
        <CourseWorkspaceCard
          v-model:lesson-form="lessonForm"
          :enrollment-filter-state="enrollmentFilterState"
          v-model:enrollment-status="enrollmentFilters.status"
          v-model:enrollment-query="enrollmentFilters.query"
          :course="selectedCourse"
          :lessons="lessons"
          :enrollments="enrollments"
          :can-manage="canManage"
          :can-create-lesson="canCreateLesson"
          :lessons-pending="lessonsQuery.isPending.value"
          :enrollments-pending="enrollmentsQuery.isPending.value"
          :lesson-pending="lessonMutation.isPending.value"
          :lesson-status-pending="lessonStatusMutation.isPending.value"
          :enrollment-pending="enrollmentMutation.isPending.value"
          :pending-enrollment-id="pendingEnrollmentId"
          :pending-enrollment-status="pendingEnrollmentStatus"
          :lessons-error-message="lessonsErrorMessage"
          :lessons-refresh-error-message="lessonsRefreshErrorMessage"
          :enrollments-error-message="enrollmentsErrorMessage"
          :enrollments-refresh-error-message="enrollmentsRefreshErrorMessage"
          :lesson-mutation-error-message="lessonMutationErrorMessage"
          :enrollment-mutation-error-message="enrollmentMutationErrorMessage"
          @create-lesson="createLesson"
          @edit="drawer = true"
          @retry-lessons="lessonsQuery.refetch()"
          @update-lesson-status="updateLessonStatus"
          @refresh-enrollments="refreshEnrollments"
          @advance-progress="advanceProgress"
          @update-enrollment-status="updateEnrollmentStatus"
        />
      </v-col>
    </v-row>

    <CourseEditorDrawer
      v-model="drawer"
      v-model:form="form"
      :course="selectedCourse"
      :can-manage="canManage"
      :can-save="canSave"
      :saving="saveMutation.isPending.value"
      :error-message="courseMutationErrorMessage"
      @save="saveCourse"
    />
  </div>
</template>
