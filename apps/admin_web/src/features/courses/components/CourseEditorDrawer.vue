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
import { codeLabelItems } from "@/core/i18n/code_labels";
import { courseLabelItems } from "../course_presenters";

const model = defineModel<boolean>({ required: true });
const form = defineModel<CourseUpsertRequest>("form", { required: true });
const { t } = useI18n();

defineProps<{
  course: Course | null;
  canManage: boolean;
  canSave: boolean;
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
    <div class="pa-5">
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
        class="mt-5 mb-4"
      >
        {{ errorMessage }}
      </v-alert>
      <v-text-field
        v-model="form.title"
        :label="t('Title')"
        :disabled="!canManage"
        variant="outlined"
        density="comfortable"
      />
      <v-textarea
        v-model="form.description"
        :label="t('Description')"
        :disabled="!canManage"
        variant="outlined"
        rows="4"
      />
      <v-text-field
        v-model="form.teacherName"
        :label="t('Teacher')"
        :disabled="!canManage"
        variant="outlined"
        density="comfortable"
      />
      <v-text-field
        v-model="form.scheduleText"
        :label="t('Schedule')"
        :disabled="!canManage"
        variant="outlined"
        density="comfortable"
      />
      <v-text-field
        v-model="form.location"
        :label="t('Location')"
        :disabled="!canManage"
        variant="outlined"
        density="comfortable"
      />
      <v-row dense>
        <v-col cols="12" sm="6">
          <v-select
            v-model="form.visibility"
            :label="t('Visibility')"
            :items="codeLabelItems(t, 'visibilityLabel', visibilityOptions)"
            :disabled="!canManage"
            variant="outlined"
            density="comfortable"
          />
        </v-col>
        <v-col cols="12" sm="6">
          <v-select
            v-model="form.status"
            :label="t('Status')"
            :items="courseLabelItems(t, 'status', statusOptions)"
            :disabled="!canManage"
            variant="outlined"
            density="comfortable"
          />
        </v-col>
      </v-row>
      <v-text-field
        v-model.number="form.capacity"
        :label="t('Capacity')"
        type="number"
        min="1"
        clearable
        :disabled="!canManage"
        variant="outlined"
        density="comfortable"
      />
      <v-btn
        v-if="canManage"
        block
        color="primary"
        :disabled="!canSave || saving"
        :loading="saving"
        @click="$emit('save')"
      >
        {{ t("common.save") }}
      </v-btn>
    </div>
  </AdminResponsiveDrawer>
</template>
