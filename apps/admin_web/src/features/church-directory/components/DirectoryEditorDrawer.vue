<script setup lang="ts">
import type { DirectoryHousehold } from "@mbc/api-contracts";
import { computed, nextTick } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import type { FormErrors } from "@/core/ui/use_form_check";

import {
  type DirectoryHouseholdForm,
  householdName,
  newPerson,
  peopleLimit
} from "../directory_models";
import DirectoryPersonFields from "./DirectoryPersonFields.vue";
import DirectoryPhoto from "./DirectoryPhoto.vue";

const drawer = defineModel<boolean>({ required: true });
const props = defineProps<{
  /** The household as saved; null while a new one is made. */
  household: DirectoryHousehold | null;
  form: DirectoryHouseholdForm;
  errors: FormErrors<string>;
  errorMessage: string;
  canManage: boolean;
  canPickAccount: boolean;
  saving: boolean;
  /** A photo, link or deletion is under way. */
  working: boolean;
}>();
const emit = defineEmits<{
  save: [];
  remove: [];
  uploadPhoto: [personId: string | null, file: File];
  removePhoto: [personId: string | null];
  link: [personId: string, memberId: string | null];
}>();

const { t } = useI18n();
const disabled = computed(() => !props.canManage || props.saving);
const title = computed(() =>
  props.household ? householdName(props.household) : t("directory.new")
);

/** What is wrong may be far above the button: the first field takes the focus. */
async function save() {
  emit("save");
  await nextTick();
  document
    .querySelector<HTMLElement>("#directory-editor-form .v-input--error input")
    ?.focus();
}

function savedPerson(id: string | null) {
  return props.household?.people.find((person) => person.id === id) ?? null;
}

function moveUp(index: number) {
  const people = props.form.people;
  people.splice(index - 1, 0, ...people.splice(index, 1));
}
</script>

<template>
  <AdminResponsiveDrawer v-model="drawer" :desktop-width="640">
    <div class="directory-editor d-flex flex-column pa-6">
      <div class="flex-grow-1">
        <AdminDrawerHeader
          :title="title"
          :close-label="t('common.close')"
          @close="drawer = false"
        />
        <v-progress-linear v-if="working" indeterminate color="primary" class="mt-4" />
        <v-form id="directory-editor-form" class="mt-6" @submit.prevent="save">
          <v-text-field
            v-model="form.city"
            :label="t('directory.city')"
            :hint="t('directory.cityHint')"
            persistent-hint
            :disabled="disabled"
            maxlength="80"
          />
          <div v-if="household" class="my-4">
            <DirectoryPhoto
              :photo-id="household.photoId"
              :label="t('directory.familyPhoto')"
              :name="title"
              :can-edit="canManage"
              :disabled="disabled || working"
              @upload="(file) => $emit('uploadPhoto', null, file)"
              @remove="$emit('removePhoto', null)"
            />
            <p class="directory-editor__hint mt-2">{{ t("directory.photoHint") }}</p>
          </div>

          <h3 class="directory-editor__title mt-6">{{ t("directory.people") }}</h3>
          <p class="directory-editor__hint mb-4">
            {{ t("directory.consentHint") }}
            <template v-if="!household">{{ t("directory.photoAfterSave") }}</template>
          </p>
          <DirectoryPersonFields
            v-for="(person, index) in form.people"
            :key="person.key"
            :person="person"
            :saved="savedPerson(person.id)"
            :index="index"
            :errors="errors"
            :disabled="disabled"
            :can-edit="canManage"
            :actions-disabled="working"
            :can-pick-account="canPickAccount"
            :can-remove="form.people.length > 1"
            @up="moveUp(index)"
            @remove="form.people.splice(index, 1)"
            @upload-photo="(file) => $emit('uploadPhoto', person.id, file)"
            @remove-photo="$emit('removePhoto', person.id)"
            @link="(memberId) => $emit('link', person.id!, memberId)"
          />
          <v-btn
            v-if="canManage && form.people.length < peopleLimit"
            variant="outlined"
            prepend-icon="mdi-account-plus-outline"
            :disabled="disabled"
            @click="form.people.push(newPerson())"
          >
            {{ t("directory.addPerson") }}
          </v-btn>
        </v-form>
      </div>

      <div class="admin-drawer-footer d-flex flex-wrap justify-end ga-2 mt-6 mx-n6 mb-n6 px-6 pb-6">
        <v-alert
          v-if="errorMessage || errors.adult?.length"
          type="error"
          variant="tonal"
          density="compact"
          class="directory-editor__error"
          role="alert"
        >
          {{ errorMessage || errors.adult![0] }}
        </v-alert>
        <v-btn
          v-if="household && canManage"
          variant="text"
          color="error"
          class="mr-auto"
          :disabled="saving || working"
          @click="$emit('remove')"
        >
          {{ t("directory.delete") }}
        </v-btn>
        <v-btn variant="text" @click="drawer = false">{{ t("common.cancel") }}</v-btn>
        <v-btn
          v-if="canManage"
          type="submit"
          form="directory-editor-form"
          color="primary"
          :disabled="saving || working"
          :loading="saving"
        >
          {{ t("common.save") }}
        </v-btn>
      </div>
    </div>
  </AdminResponsiveDrawer>
</template>

<style scoped>
.directory-editor {
  min-height: 100%;
}

.directory-editor__error {
  flex: 1 0 100%;
}

.directory-editor__title {
  font-size: var(--mbc-size-section);
  font-weight: var(--mbc-weight-section);
}

.directory-editor__hint {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}
</style>
