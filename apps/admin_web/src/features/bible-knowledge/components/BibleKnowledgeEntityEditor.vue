<script setup lang="ts">
import type { BibleKnowledgeEntity } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";
import type { FormErrors } from "@/core/ui/use_form_check";

import { bibleKnowledgeLabelItems } from "../bible_knowledge_presenters";
import type { BibleKnowledgeEditorForm } from "../bible_knowledge_workspace_models";
import BibleKnowledgeVerseNames from "./BibleKnowledgeVerseNames.vue";

const form = defineModel<BibleKnowledgeEditorForm>({ required: true });
const props = defineProps<{
  selectedEntity: BibleKnowledgeEntity | null;
  canManage: boolean;
  errors: FormErrors<"id" | "name" | "category" | "verseNames">;
  saving: boolean;
  deleting: boolean;
  errorMessage: string;
}>();
const emit = defineEmits<{
  addSection: [];
  moveSection: [index: number, direction: -1 | 1];
  removeSection: [index: number];
  save: [];
  delete: [];
}>();

const { t } = useI18n();
const confirm = useConfirmAction();

function askDelete() {
  confirm.ask({
    title: withNames(t("confirm.knowledgeDelete.title"), {
      name: props.selectedEntity?.name ?? ""
    }),
    message: t("confirm.knowledgeDelete.message"),
    confirmLabel: t("Delete"),
    action: () => emit("delete")
  });
}
</script>

<template>
  <v-form class="knowledge-editor mt-5" :disabled="saving || deleting" @submit.prevent="$emit('save')">
    <AdminSection :level="3" :title="t('bibleKnowledgePage.group.details')">
      <v-text-field v-model="form.id" :label="t('ID')" :error-messages="errors.id" density="comfortable" variant="outlined" :readonly="!!selectedEntity" />
      <v-row dense>
        <v-col cols="12" md="6">
          <v-select v-model="form.type" :label="t('Type')" :items="bibleKnowledgeLabelItems(t, 'type', ['person', 'place'])" density="comfortable" variant="outlined" />
        </v-col>
        <v-col cols="12" md="6">
          <v-select v-model="form.status" :label="t('Status')" :items="bibleKnowledgeLabelItems(t, 'status', ['draft', 'processing', 'needs_review', 'published', 'archived', 'failed'])" density="comfortable" variant="outlined" />
        </v-col>
        <v-col cols="12" md="6">
          <v-text-field v-model="form.name" :label="t('Name')" :error-messages="errors.name" density="comfortable" variant="outlined" />
        </v-col>
        <v-col cols="12" md="6">
          <v-text-field v-model="form.category" :label="t('Category')" :error-messages="errors.category" density="comfortable" variant="outlined" />
        </v-col>
      </v-row>
      <v-textarea v-model="form.summary" :label="t('Summary')" rows="3" density="comfortable" variant="outlined" />
      <v-textarea v-model="form.description" :label="t('Description')" rows="5" density="comfortable" variant="outlined" />
    </AdminSection>

    <AdminSection :level="3" :title="t('Sections')" :description="t('bible.sectionsSubtitle')">
      <template #actions>
        <v-btn size="small" variant="outlined" prepend-icon="mdi-plus" @click="$emit('addSection')">{{ t("Add") }}</v-btn>
      </template>
      <div v-for="(section, index) in form.sections" :key="index" class="knowledge-editor__section">
        <div class="d-flex justify-space-between align-center mb-3">
          <div class="knowledge-editor__section-title">{{ t("Section") }} {{ index + 1 }}</div>
          <div class="d-flex ga-1">
            <v-btn class="knowledge-editor__icon" icon="mdi-arrow-up" size="small" variant="text" :disabled="index === 0" :aria-label="t('Move section up')" :title="t('Move section up')" @click="$emit('moveSection', index, -1)" />
            <v-btn class="knowledge-editor__icon" icon="mdi-arrow-down" size="small" variant="text" :disabled="index === form.sections.length - 1" :aria-label="t('Move section down')" :title="t('Move section down')" @click="$emit('moveSection', index, 1)" />
            <v-btn class="knowledge-editor__icon" icon="mdi-delete-outline" size="small" variant="text" :aria-label="t('Remove section')" :title="t('Remove section')" @click="$emit('removeSection', index)" />
          </div>
        </div>
        <v-row dense>
          <v-col cols="12" md="4">
            <v-text-field v-model="section.type" :label="t('Type')" density="compact" variant="outlined" />
          </v-col>
          <v-col cols="12" md="8">
            <v-text-field v-model="section.title" :label="t('Title')" density="compact" variant="outlined" />
          </v-col>
        </v-row>
        <v-textarea v-model="section.body" :label="t('Body')" rows="4" density="compact" variant="outlined" hide-details />
      </div>
    </AdminSection>

    <AdminSection :level="3" :title="t('bibleKnowledgePage.group.matching')">
      <v-textarea v-model="form.aliasesText" :label="t('Aliases')" rows="4" density="comfortable" variant="outlined" />
      <BibleKnowledgeVerseNames v-model="form.verseNames" :checked="Boolean(errors.verseNames)" />
    </AdminSection>

    <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-4">{{ errorMessage }}</v-alert>
    <div class="admin-drawer-footer knowledge-editor__footer">
      <v-btn v-if="selectedEntity" color="error" variant="text" :disabled="!canManage || saving || deleting" :loading="deleting" @click="askDelete">
        {{ t("Delete") }}
      </v-btn>
      <div v-else />
      <v-btn type="submit" color="primary" :disabled="!canManage || saving || deleting" :loading="saving">
        {{ t("common.save") }}
      </v-btn>
    </div>
    <AdminConfirmAction :confirm="confirm" />
  </v-form>
</template>

<style scoped>
.knowledge-editor__section {
  margin-bottom: var(--mbc-space-md);
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.knowledge-editor__section-title {
  font-size: var(--mbc-size-table);
  font-weight: 500;
}

.knowledge-editor__icon {
  color: var(--mbc-text-2);
}

/* The footer runs edge to edge across the drawer's 20px padding. */
.knowledge-editor__footer {
  display: flex;
  justify-content: space-between;
  gap: var(--mbc-space-sm);
  margin-inline: calc(-1 * (var(--mbc-space-lg) + var(--mbc-space-xs)));
  padding: var(--mbc-space-md) calc(var(--mbc-space-lg) + var(--mbc-space-xs))
    calc(var(--mbc-space-lg) + var(--mbc-space-xs));
}
</style>
