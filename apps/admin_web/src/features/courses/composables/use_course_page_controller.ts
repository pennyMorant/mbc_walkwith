import type {
  Course,
  CourseCreateRequest,
  CourseEnrollment,
  CourseEnrollmentStatus,
  CourseLesson,
  CourseLessonCreateRequest,
  CourseLessonStatus
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import { requireSelected } from "@/core/actions/action_guard";
import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  courseStatusOptions,
  createCourse,
  createCourseLesson,
  updateCourse,
  updateCourseEnrollment,
  updateCourseLesson
} from "@/core/api/courses";
import {
  renewRefusedSubmission,
  renewUsedSubmission
} from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { refreshAdminNameOptions } from "@/core/query/use_admin_name_options";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import {
  useDrawerDirtyGuard,
  type SentFormValues
} from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  buildCourseLessonPayload,
  clampLessonCount,
  courseResourceTargetsSelection,
  courseSaveIntent,
  emptyCourseForm,
  emptyLessonForm,
  sameCourseLessonPayload,
  type CourseSaveIntent
} from "../course_workspace_models";
import { useCourseCatalogQuery } from "./use_course_catalog_query";
import { useCourseMutationFeedback } from "./use_course_mutation_feedback";
import { useCourseWorkspaceQueries } from "./use_course_workspace_queries";

export function useCoursePageController() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedCourse = ref<Course | null>(null);
  const drawer = ref(false);
  const mutationFeedback = useCourseMutationFeedback(
    selectedCourse,
    t,
    (scope) => scope !== "course" || drawer.value
  );
  const {
    filters,
    coursesQuery,
    courses,
    initialError: coursesError,
    refreshError: coursesRefreshError,
    filterState: courseFilterState,
    pages: coursePages,
    refreshList: refreshCourses
  } = useCourseCatalogQuery(queryClient);
  const form = reactive<CourseCreateRequest>(emptyCourseForm());
  const lessonForm = reactive(emptyLessonForm());
  const editor = useDrawerDirtyGuard({ drawer, forms: { course: () => form } });
  // The lesson form stays on the page, under the chosen course.
  const lessonEditor = useDrawerDirtyGuard({
    forms: { lesson: () => lessonForm }
  });
  const selectedCourseId = computed(() => selectedCourse.value?.id ?? null);
  const {
    enrollmentFilterState,
    enrollmentFilters,
    enrollmentPages,
    enrollments,
    enrollmentsErrorMessage,
    enrollmentsQuery,
    enrollmentsRefreshErrorMessage,
    invalidateCourseResources,
    lessons,
    lessonsErrorMessage,
    lessonsQuery,
    lessonsRefreshErrorMessage,
    refreshEnrollments,
    resetEnrollmentFilters
  } = useCourseWorkspaceQueries(selectedCourseId, queryClient, t);
  const canManage = computed(() => authStore.can("courses:manage"));
  const courseCheck = useFormCheck(() => ({
    title: form.title.trim() ? null : t("form.required")
  }));
  const lessonCheck = useFormCheck(() => ({
    title: lessonForm.title.trim() ? null : t("form.required")
  }));
  const courseMutationErrorMessage = mutationFeedback.messageFor("course");
  const lessonMutationErrorMessage = mutationFeedback.messageFor(
    "lesson-create",
    "lesson-status"
  );
  const enrollmentMutationErrorMessage =
    mutationFeedback.messageFor("enrollment");

  const saveMutation = useMutation({
    onMutate: () => mutationFeedback.begin("course"),
    mutationFn: (intent: CourseSaveIntent & { sent: SentFormValues }) => {
      requireManageAccess();
      return intent.courseId
        ? updateCourse(intent.courseId, intent.payload)
        : createCourse({
            ...intent.payload,
            clientRequestId: intent.clientRequestId
          });
    },
    onSuccess: async (course, intent, context) => {
      toast.success(t("action.saved"));
      // A drawer closed while the save ran stays closed.
      if (
        !intent.courseId &&
        context &&
        mutationFeedback.isCurrent(context) &&
        drawer.value
      ) {
        resetWorkspaceInputs();
        selectedCourse.value = course;
        courseCheck.reset();
      }
      showSavedCourse(course, intent.sent);
      void refreshAdminNameOptions(queryClient);
      await queryClient.invalidateQueries({ queryKey: ["courses"] });
      showSavedCourse(course, intent.sent);
    },
    // The form keeps its submission id, so saving again cannot add a second
    // course. When that id already created another course, the list reloads
    // and the form keeps what was typed under a new id. A lesson likewise.
    onError: (error, intent, context) => {
      if (renewRefusedSubmission(form, intent.clientRequestId, error)) {
        void queryClient.invalidateQueries({ queryKey: ["courses"] });
      }
      mutationFeedback.capture(error, intent, context);
    }
  });
  const lessonMutation = useMutation({
    onMutate: () => mutationFeedback.begin("lesson-create"),
    mutationFn: (input: {
      courseId: string;
      payload: CourseLessonCreateRequest;
    }) => {
      requireManageAccess();
      return createCourseLesson(input.courseId, input.payload);
    },
    onSuccess: async (lesson, variables, context) => {
      toast.success(t("action.saved"));
      await invalidateCourseResources(lesson.courseId, "course-lessons");
      if (!context || !mutationFeedback.isCurrent(context)) {
        return;
      }
      if (sameCourseLessonPayload(lessonForm, variables.payload)) {
        resetLessonForm(variables.payload.position + 1);
      } else {
        renewUsedSubmission(lessonForm, variables.payload.clientRequestId);
      }
      syncSelectedCourseFromCatalog(lesson.courseId);
    },
    onError: (error, { courseId, payload }, context) => {
      if (renewRefusedSubmission(lessonForm, payload.clientRequestId, error)) {
        void invalidateCourseResources(courseId, "course-lessons");
      }
      mutationFeedback.capture(error, { courseId, payload }, context);
    }
  });
  const lessonStatusMutation = useMutation({
    onMutate: () => mutationFeedback.begin("lesson-status"),
    mutationFn: (input: {
      courseId: string;
      lessonId: string;
      status: CourseLessonStatus;
    }) => {
      requireManageAccess();
      return updateCourseLesson(input.courseId, input.lessonId, {
        status: input.status
      });
    },
    onSuccess: async (lesson, _variables, context) => {
      toast.success(t("action.saved"));
      await invalidateCourseResources(lesson.courseId, "course-lessons");
      if (context && mutationFeedback.isCurrent(context)) {
        syncSelectedCourseFromCatalog(lesson.courseId);
      }
    },
    onError: mutationFeedback.capture
  });
  const enrollmentMutation = useMutation({
    onMutate: () => mutationFeedback.begin("enrollment"),
    mutationFn: (input: {
      courseId: string;
      enrollmentId: string;
      status?: CourseEnrollmentStatus;
      completedLessonCount?: number;
    }) => {
      requireManageAccess();
      return updateCourseEnrollment(
        input.courseId,
        input.enrollmentId,
        {
          status: input.status,
          completedLessonCount: input.completedLessonCount
        }
      );
    },
    onSuccess: async (enrollment, _variables, context) => {
      toast.success(t("action.saved"));
      await invalidateCourseResources(
        enrollment.courseId,
        "course-enrollments"
      );
      if (context && mutationFeedback.isCurrent(context)) {
        syncSelectedCourseFromCatalog(enrollment.courseId);
      }
    },
    onError: mutationFeedback.capture
  });
  const pendingEnrollmentId = computed(
    () => enrollmentMutation.variables.value?.enrollmentId ?? null
  );
  const pendingEnrollmentStatus = computed(
    () => enrollmentMutation.variables.value?.status ?? null
  );

  const listErrorMessage = computed(() =>
    coursesError.value
      ? formatApiErrorMessage(coursesError.value, t)
      : ""
  );
  const listRefreshErrorMessage = computed(() =>
    coursesRefreshError.value
      ? formatApiErrorMessage(coursesRefreshError.value, t)
      : ""
  );
  function requireManageAccess() {
    if (!canManage.value) {
      throw new Error(t("Course manage access required"));
    }
  }

  /**
   * The saved course, if it is the one chosen now: its drawer may have been
   * closed and opened again while the save ran or the list reloaded.
   */
  function showSavedCourse(course: Course, sent: SentFormValues) {
    if (selectedCourse.value?.id !== course.id) return;
    selectedCourse.value = course;
    if (drawer.value) {
      editor.refill("course", () => fillCourseForm(course), sent);
    }
  }

  function fillCourseForm(course: Course) {
    Object.assign(form, {
      title: course.title,
      description: course.description,
      teacherName: course.teacherName,
      location: course.location,
      scheduleText: course.scheduleText,
      visibility: course.visibility,
      status: course.status,
      capacity: course.capacity
    });
  }

  function openCourse(course: Course) {
    if (selectedCourse.value?.id !== course.id) {
      resetWorkspaceInputs();
      mutationFeedback.reset();
    }
    mutationFeedback.clear("course");
    selectedCourse.value = course;
    courseCheck.reset();
    fillCourseForm(course);
    editor.markClean();
    drawer.value = true;
  }

  function newCourse() {
    lessonEditor.requestLeave(startCourse);
  }

  function startCourse() {
    resetWorkspaceInputs();
    mutationFeedback.reset();
    selectedCourse.value = null;
    courseCheck.reset();
    Object.assign(form, emptyCourseForm());
    editor.markClean();
    drawer.value = true;
  }

  function selectCourse(course: Course) {
    if (course.id === selectedCourse.value?.id) {
      selectedCourse.value = course;
      return;
    }
    lessonEditor.requestLeave(() => {
      openCourse(course);
      drawer.value = false;
    });
  }

  function editCourse() {
    if (selectedCourse.value) openCourse(selectedCourse.value);
  }

  function syncSelectedCourseFromCatalog(courseId: string) {
    if (selectedCourse.value?.id !== courseId) {
      return;
    }
    selectedCourse.value =
      courses.value.find((course) => course.id === courseId) ??
      selectedCourse.value;
  }

  function resetLessonForm(position = 0) {
    Object.assign(lessonForm, emptyLessonForm(position));
    lessonEditor.markClean();
    lessonCheck.reset();
  }

  function resetWorkspaceInputs() {
    resetLessonForm();
    resetEnrollmentFilters();
  }

  function advanceProgress(enrollment: CourseEnrollment) {
    const course = selectedCourse.value;
    if (
      !canManage.value ||
      !course ||
      !courseResourceTargetsSelection(course.id, enrollment.courseId) ||
      enrollmentMutation.isPending.value ||
      enrollment.completedLessonCount >= course.lessonCount
    ) {
      return;
    }
    enrollmentMutation.mutate({
      courseId: enrollment.courseId,
      enrollmentId: enrollment.id,
      completedLessonCount: clampLessonCount(
        enrollment.completedLessonCount + 1,
        course.lessonCount
      )
    });
  }

  function saveCourse() {
    if (
      !canManage.value ||
      saveMutation.isPending.value ||
      !courseCheck.check()
    ) {
      return;
    }
    saveMutation.mutate({
      ...courseSaveIntent(selectedCourse.value?.id ?? null, form),
      sent: editor.values("course")
    });
  }

  function createLesson() {
    if (
      !canManage.value ||
      !selectedCourse.value ||
      lessonMutation.isPending.value ||
      !lessonCheck.check()
    ) {
      return;
    }
    const course = requireSelected(
      selectedCourse.value,
      t("No course selected.")
    );
    lessonMutation.mutate({
      courseId: course.id,
      payload: buildCourseLessonPayload(lessonForm)
    });
  }

  function updateLessonStatus(
    lesson: CourseLesson,
    status: CourseLessonStatus
  ) {
    if (
      !canManage.value ||
      !courseResourceTargetsSelection(
        selectedCourse.value?.id ?? null,
        lesson.courseId
      ) ||
      lessonStatusMutation.isPending.value
    ) {
      return;
    }
    lessonStatusMutation.mutate({
      courseId: lesson.courseId,
      lessonId: lesson.id,
      status
    });
  }

  function updateEnrollmentStatus(
    enrollment: CourseEnrollment,
    status: CourseEnrollmentStatus
  ) {
    const course = selectedCourse.value;
    if (
      !canManage.value ||
      !course ||
      !courseResourceTargetsSelection(course.id, enrollment.courseId) ||
      enrollmentMutation.isPending.value
    ) {
      return;
    }
    enrollmentMutation.mutate({
      courseId: enrollment.courseId,
      enrollmentId: enrollment.id,
      status,
      ...(status === "completed"
        ? { completedLessonCount: course.lessonCount }
        : {})
    });
  }

  return {
    advanceProgress,
    canManage,
    courseErrors: courseCheck.errors,
    courseFilterState,
    courseStatusOptions,
    courseMutationErrorMessage,
    coursePages,
    courses,
    coursesQuery,
    createLesson,
    drawer: editor.drawer,
    editCourse,
    editor,
    enrollmentFilterState,
    enrollmentFilters,
    enrollmentMutationErrorMessage,
    refreshEnrollments,
    enrollmentMutation,
    pendingEnrollmentId,
    pendingEnrollmentStatus,
    enrollmentPages,
    enrollments,
    enrollmentsErrorMessage,
    enrollmentsQuery,
    enrollmentsRefreshErrorMessage,
    filters,
    form,
    lessonEditor,
    lessonErrors: lessonCheck.errors,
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
  };
}
