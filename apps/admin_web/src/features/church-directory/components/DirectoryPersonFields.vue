<script setup lang="ts">
import type { DirectoryPerson } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import { withNames } from "@/core/ui/use_confirm_action";
import type { FormErrors } from "@/core/ui/use_form_check";

import { type DirectoryPersonForm, personName } from "../directory_models";
import DirectoryAccountLink from "./DirectoryAccountLink.vue";
import DirectoryPhoto from "./DirectoryPhoto.vue";

const props = defineProps<{
  person: DirectoryPersonForm;
  /** The person as saved; null until the first save. */
  saved: DirectoryPerson | null;
  index: number;
  errors: FormErrors<string>;
  canEdit: boolean;
  disabled: boolean;
  actionsDisabled: boolean;
  canPickAccount: boolean;
  canRemove: boolean;
}>();
defineEmits<{
  up: [];
  remove: [];
  uploadPhoto: [file: File];
  removePhoto: [];
  link: [memberId: string | null];
}>();

const { t } = useI18n();
const title = computed(
  () =>
    personName(props.person) ||
    withNames(t("directory.personNumber"), { number: String(props.index + 1) })
);
const errorsOf = (field: string) =>
  props.errors[`${props.person.key}.${field}`] ?? [];
</script>

<template>
  <section class="directory-person">
    <header class="directory-person__header">
      <h4 class="directory-person__title">{{ title }}</h4>
      <template v-if="!disabled">
        <v-btn
          v-if="index > 0"
          icon="mdi-arrow-up"
          size="small"
          variant="text"
          :aria-label="withNames(t('directory.moveUp'), { name: title })"
          @click="$emit('up')"
        />
        <v-btn
          v-if="canRemove"
          icon="mdi-close"
          size="small"
          variant="text"
          :aria-label="withNames(t('directory.removePerson'), { name: title })"
          @click="$emit('remove')"
        />
      </template>
    </header>

    <div class="directory-person__pair">
      <v-text-field
        v-model="person.nameZh"
        :label="t('directory.nameZh')"
        :error-messages="errorsOf('name')"
        :disabled="disabled"
        maxlength="80"
        hide-details="auto"
      />
      <v-text-field
        v-model="person.nameEn"
        :label="t('directory.nameEn')"
        :disabled="disabled"
        maxlength="80"
        hide-details="auto"
      />
    </div>
    <div class="directory-person__pair directory-person__pair--switches">
      <v-switch
        v-model="person.isShown"
        :label="t('directory.isShown')"
        :disabled="disabled"
        color="primary"
        hide-details
      />
      <v-switch
        v-model="person.isChild"
        :label="t('directory.isChild')"
        :disabled="disabled"
        color="primary"
        hide-details
      />
    </div>
    <p v-if="person.isChild" class="directory-person__hint">
      {{ t("directory.childHint") }}
    </p>
    <template v-else>
      <div class="directory-person__pair">
        <div>
          <v-text-field
            v-model="person.phone"
            type="tel"
            :label="t('directory.phone')"
            :error-messages="errorsOf('phone')"
            :disabled="disabled"
            maxlength="40"
            hide-details="auto"
          />
          <v-checkbox
            v-if="person.phone.trim()"
            v-model="person.showsPhone"
            density="compact"
            :label="t('directory.showsPhone')"
            :disabled="disabled"
            :messages="saved?.hidesPhone ? [t('directory.hiddenByPerson')] : []"
            hide-details="auto"
          />
        </div>
        <div>
          <v-text-field
            v-model="person.email"
            type="email"
            :label="t('directory.email')"
            :error-messages="errorsOf('email')"
            :disabled="disabled"
            maxlength="254"
            hide-details="auto"
          />
          <v-checkbox
            v-if="person.email.trim()"
            v-model="person.showsEmail"
            density="compact"
            :label="t('directory.showsEmail')"
            :disabled="disabled"
            :messages="saved?.hidesEmail ? [t('directory.hiddenByPerson')] : []"
            hide-details="auto"
          />
        </div>
      </div>
      <template v-if="saved && !saved.isChild">
        <DirectoryPhoto
          :photo-id="saved.photoId"
          :label="t('directory.personPhoto')"
          :name="title"
          :can-edit="canEdit"
          :disabled="disabled || actionsDisabled"
          @upload="(file) => $emit('uploadPhoto', file)"
          @remove="$emit('removePhoto')"
        />
        <DirectoryAccountLink
          :person="saved"
          :can-pick="canPickAccount"
          :can-edit="canEdit"
          :disabled="disabled || actionsDisabled"
          @link="(memberId) => $emit('link', memberId)"
        />
      </template>
    </template>
  </section>
</template>

<style scoped>
.directory-person {
  display: grid;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-lg) 0;
  border-top: 1px solid var(--mbc-line);
}

.directory-person__header {
  display: flex;
  min-height: 40px;
  align-items: center;
  gap: 4px;
}

.directory-person__title {
  min-width: 0;
  flex: 1 1 auto;
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.directory-person__pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: var(--mbc-space-md);
}

.directory-person__hint {
  margin: 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
}

@media (max-width: 520px) {
  .directory-person__pair:not(.directory-person__pair--switches) {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
