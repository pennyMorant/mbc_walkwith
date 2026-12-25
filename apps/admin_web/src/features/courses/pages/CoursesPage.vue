<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import CourseCatalogCard from "../components/CourseCatalogCard.vue";
import CourseEditorDrawer from "../components/CourseEditorDrawer.vue";
import CourseWorkspaceCard from "../components/CourseWorkspaceCard.vue";
import { useCoursePageController } from "../composables/use_course_page_controller";
import { codeLabelItems } from "@/core/i18n/code_labels";
import { courseLabelItems } from "../course_presenters";

const {
  advanceProgress,
  canManage,
  courseErrors,
  courseFilterState,
  courseStatusOptions,
  courseMutationErrorMessage,
  coursePages,
  courses,
  coursesQuery,
  createLesson,
  drawer,
  editCourse,
  editor,
  enrollmentFilterState,
  enrollmentFilters,
  refreshEnrollments,
  enrollmentMutationErrorMessage,
  enrollmentMutation,
  pendingEnrollmentId,
  pendingEnrollmentStatus,
  enrollmentPages,
  enrollments,
  lessonEditor,
  lessonErrors,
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

    <div class="courses-page__layout mt-4">
      <div class="courses-page__catalog">
        <CourseCatalogCard
          v-model:query="filters.query"
          v-model:status="filters.status"
          v-model:visibility="filters.visibility"
          :status-items="courseLabelItems(t, 'status', courseStatusOptions, t('common.all'))"
          :visibility-items="codeLabelItems(t, 'visibilityLabel', ['public', 'members', 'private'], t('common.all'))"
          :filter-state="courseFilterState"
          :courses="courses"
          :pages="coursePages"
          :error-message="listErrorMessage"
          :refresh-error-message="listRefreshErrorMessage"
          :pending="coursesQuery.isPending.value"
          :selected-course-id="selectedCourse?.id ?? null"
          @retry="refreshCourses"
          @select="selectCourse"
        />
      </div>

      <div class="courses-page__workspace">
        <CourseWorkspaceCard
          v-model:lesson-form="lessonForm"
          :enrollment-filter-state="enrollmentFilterState"
          v-model:enrollment-status="enrollmentFilters.status"
          v-model:enrollment-query="enrollmentFilters.query"
          :course="selectedCourse"
          :lessons="lessons"
          :enrollments="enrollments"
          :enrollment-pages="enrollmentPages"
          :can-manage="canManage"
          :lesson-errors="lessonErrors"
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
          @edit="editCourse"
          @retry-lessons="lessonsQuery.refetch()"
          @update-lesson-status="updateLessonStatus"
          @refresh-enrollments="refreshEnrollments"
          @advance-progress="advanceProgress"
          @update-enrollment-status="updateEnrollmentStatus"
        />
      </div>
    </div>

    <CourseEditorDrawer
      v-model="drawer"
      v-model:form="form"
      :course="selectedCourse"
      :can-manage="canManage"
      :errors="courseErrors"
      :saving="saveMutation.isPending.value"
      :error-message="courseMutationErrorMessage"
      @save="saveCourse"
    />
    <AdminUnsavedChangesDialog :guard="editor" />
    <AdminUnsavedChangesDialog :guard="lessonEditor" />
  </div>
</template>

<style scoped>
/* The catalog beside the workspace on wide screens, above it on narrow ones. */
.courses-page__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--mbc-space-2xl) var(--mbc-space-xl);
}

@media (min-width: 1280px) {
  .courses-page__layout {
    grid-template-columns: minmax(320px, 5fr) minmax(0, 7fr);
  }
}

.courses-page__catalog,
.courses-page__workspace {
  min-width: 0;
}
</style>
