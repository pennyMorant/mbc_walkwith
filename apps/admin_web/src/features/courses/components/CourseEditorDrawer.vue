<script setup lang="ts">
import type {
  Course,
  CourseStatus,
  CourseUpsertRequest,
  LifePostVisibility
} from "@mbc/api-contracts";

import { courseStatusOptions } from "@/core/api/courses";
import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import { codeLabelItems } from "@/core/i18n/code_labels";
import { courseLabelItems } from "../course_presenters";

const model = defineModel<boolean>({ required: true });
const form = defineModel<CourseUpsertRequest>("form", { required: true });
const { t } = useI18n();

defineProps<{
  course: Course | null;
  canManage: boolean;
  errors: FormErrors<"title">;
  saving: boolean;
  errorMessage: string;
}>();

defineEmits<{
  save: [];
}>();

const visibilityOptions: LifePostVisibility[] = ["public", "members", "private"];
const statusOptions: CourseStatus[] = courseStatusOptions;
</script>

<template>
  <AdminResponsiveDrawer
    v-model="model"
    :desktop-width="480"
    class="pa-0"
  >
    <div class="course-editor-drawer d-flex flex-column pa-6">
      <div class="flex-grow-1">
        <AdminDrawerHeader
          :title="course ? t('Edit course') : t('New course')"
          :subtitle="course?.title || t('Course')"
          :close-label="t('common.close')"
          @close="model = false"
        />
        <v-alert
          v-if="errorMessage"
          type="error"
          variant="tonal"
          class="mt-6"
        >
          {{ errorMessage }}
        </v-alert>
        <div class="mt-6">
          <v-text-field
            v-model="form.title"
            :label="t('Title')"
            :error-messages="errors.title"
            :disabled="!canManage || saving"
            variant="outlined"
            density="comfortable"
          />
          <v-textarea
            v-model="form.description"
            :label="t('Description')"
            :disabled="!canManage || saving"
            variant="outlined"
            rows="4"
          />
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.teacherName"
                :label="t('Teacher')"
                :disabled="!canManage || saving"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.scheduleText"
                :label="t('Schedule')"
                :disabled="!canManage || saving"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.location"
                :label="t('Location')"
                :disabled="!canManage || saving"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model.number="form.capacity"
                :label="t('Capacity')"
                type="number"
                min="1"
                clearable
                :disabled="!canManage || saving"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="form.visibility"
                :label="t('Visibility')"
                :items="codeLabelItems(t, 'visibilityLabel', visibilityOptions)"
                :disabled="!canManage || saving"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-select
                v-model="form.status"
                :label="t('Status')"
                :items="courseLabelItems(t, 'status', statusOptions)"
                :disabled="!canManage || saving"
                variant="outlined"
                density="comfortable"
              />
            </v-col>
          </v-row>
        </div>
      </div>

      <div class="admin-drawer-footer d-flex justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
        <v-btn variant="text" @click="model = false">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn
          v-if="canManage"
          color="primary"
          :disabled="saving"
          :loading="saving"
          @click="$emit('save')"
        >
          {{ t("common.save") }}
        </v-btn>
      </div>
    </div>
  </AdminResponsiveDrawer>
</template>

<style scoped>
/* The footer rests at the drawer's foot even when the form is short. */
.course-editor-drawer {
  min-height: 100%;
}
</style>
