<script setup lang="ts">
import type {
  CourseLesson,
  CourseLessonStatus
} from "@mbc/api-contracts";

import { lessonStatusOptions } from "@/core/api/courses";
import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import {
  courseLabel,
  courseLabelItems,
  courseLessonStatusTone,
  formatCourseDateTime
} from "../course_presenters";

export type LessonForm = {
  title: string;
  description: string;
  startsAt: string;
  status: CourseLessonStatus;
  position: number;
};

const lessonForm = defineModel<LessonForm>("lessonForm", { required: true });
defineProps<{
  lessons: CourseLesson[];
  canManage: boolean;
  lessonErrors: FormErrors<"title">;
  lessonsPending: boolean;
  lessonPending: boolean;
  lessonStatusPending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
}>();
defineEmits<{
  createLesson: [];
  retry: [];
  updateLessonStatus: [lesson: CourseLesson, status: CourseLessonStatus];
}>();

const { locale, t } = useI18n();
</script>

<template>
  <AdminSection class="pa-4" :title="t('Lessons')" :level="3">
    <v-alert
      v-if="errorMessage || refreshErrorMessage"
      :type="errorMessage ? 'error' : 'warning'"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      <div class="d-flex align-center justify-space-between ga-3">
        <span>{{ errorMessage || refreshErrorMessage }}</span>
        <v-btn size="small" variant="text" @click="$emit('retry')">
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
      v-if="lessonsPending"
      indeterminate
      color="primary"
      class="mb-2"
    />
    <template v-if="!errorMessage">
      <p v-if="!lessonsPending && lessons.length === 0" class="course-lessons__empty">
        {{ t("No lessons yet.") }}
      </p>
      <ul v-else class="course-lessons">
        <li v-for="lesson in lessons" :key="lesson.id" class="course-lessons__row">
          <div class="course-lessons__copy">
            <div class="font-weight-medium">{{ lesson.title }}</div>
            <div class="course-lessons__meta">
              <template v-if="lesson.startsAt">
                {{ formatCourseDateTime(lesson.startsAt, locale) }}
              </template>
              <template v-else>{{ t("common.notSet") }}</template>
            </div>
            <div v-if="lesson.description" class="course-lessons__meta">
              {{ lesson.description }}
            </div>
          </div>
          <div class="course-lessons__end">
            <AdminStatusBadge
              :label="courseLabel(t, 'lessonStatus', lesson.status)"
              :tone="courseLessonStatusTone(lesson.status)"
            />
            <v-btn
              v-if="canManage && lesson.status === 'scheduled'"
              size="small"
              variant="outlined"
              :disabled="lessonStatusPending"
              :loading="lessonStatusPending"
              @click="$emit('updateLessonStatus', lesson, 'published')"
            >
              {{ t("Publish") }}
            </v-btn>
            <v-btn
              v-if="canManage && lesson.status !== 'completed'"
              size="small"
              variant="text"
              :disabled="lessonStatusPending"
              @click="$emit('updateLessonStatus', lesson, 'completed')"
            >
              {{ t("courses.completeLesson") }}
            </v-btn>
          </div>
        </li>
      </ul>
    </template>

    <div v-if="canManage" class="course-lessons__form mt-4">
      <v-row dense>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="lessonForm.title"
            :disabled="lessonPending"
            :label="t('Lesson title')"
            :error-messages="lessonErrors.title"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="lessonForm.startsAt"
            :disabled="lessonPending"
            :label="t('Starts at')"
            type="datetime-local"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="6">
          <v-text-field
            v-model="lessonForm.description"
            :disabled="lessonPending"
            :label="t('Description')"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="8" md="4">
          <v-select
            v-model="lessonForm.status"
            :disabled="lessonPending"
            :label="t('Status')"
            :items="courseLabelItems(t, 'lessonStatus', lessonStatusOptions)"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="4" md="2">
          <v-text-field
            v-model.number="lessonForm.position"
            :disabled="lessonPending"
            :label="t('Order')"
            type="number"
            min="0"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
      </v-row>
      <div class="d-flex justify-end mt-3">
        <v-btn
          color="primary"
          :disabled="lessonPending"
          :loading="lessonPending"
          @click="$emit('createLesson')"
        >
          {{ t("Add") }}
        </v-btn>
      </div>
    </div>
  </AdminSection>
</template>

<style scoped>
.course-lessons {
  margin: 0;
  padding: 0;
  list-style: none;
}

.course-lessons__row {
  display: flex;
  min-width: 0;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-lg);
  padding-block: var(--mbc-space-md);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.course-lessons__row + .course-lessons__row {
  border-top: 1px solid var(--mbc-line);
}

.course-lessons__copy {
  min-width: 0;
}

.course-lessons__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  overflow-wrap: anywhere;
}

.course-lessons__end {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--mbc-space-sm);
}

.course-lessons__empty {
  margin: 0;
  padding-block: var(--mbc-space-md);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

/* The new-lesson form is an inset group under the list. */
.course-lessons__form {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

/* Phones: the status and actions move under the text. */
@media (max-width: 600px) {
  .course-lessons__row {
    align-items: stretch;
    flex-direction: column;
    gap: var(--mbc-space-sm);
  }

  .course-lessons__end {
    justify-content: flex-start;
  }
}
</style>
