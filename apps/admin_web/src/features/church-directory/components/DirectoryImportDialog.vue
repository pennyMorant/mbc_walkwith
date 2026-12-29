<script setup lang="ts">
import type {
  DirectoryImportHousehold,
  DirectoryImportPreview
} from "@mbc/api-contracts";
import { computed, ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDialogActions from "@/core/ui/AdminDialogActions.vue";
import AdminDialogHeader from "@/core/ui/AdminDialogHeader.vue";
import { withNames } from "@/core/ui/use_confirm_action";

import { householdName } from "../directory_models";

const open = defineModel<boolean>({ required: true });
/** The households to add, by their first line. */
const chosen = defineModel<number[]>("chosen", { required: true });
const props = defineProps<{
  fileName: string;
  preview: DirectoryImportPreview | null;
  reading: boolean;
  importing: boolean;
  errorMessage: string;
}>();
const emit = defineEmits<{ template: []; choose: [file: File]; run: [] }>();

const { t } = useI18n();
const input = ref<HTMLInputElement | null>(null);
const problemsShown = 20;
const problems = computed(() => props.preview?.problems ?? []);
const ready = computed(
  () => props.preview !== null && problems.value.length === 0
);

function picked(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (file) emit("choose", file);
  target.value = "";
}

function detail(household: DirectoryImportHousehold) {
  return [
    household.city,
    ...household.people.flatMap(({ phone, email }) => [phone, email]),
    household.sameAs.length > 0 &&
      withNames(t("directory.importSame"), { names: household.sameAs.join(", ") })
  ]
    .filter(Boolean)
    .join(" · ");
}
</script>

<template>
  <v-dialog
    v-model="open"
    :aria-label="t('directory.import')"
    max-width="640"
    scrollable
    :persistent="importing"
  >
    <v-card>
      <AdminDialogHeader
        :title="t('directory.import')"
        :close-label="t('common.close')"
        :close-disabled="importing"
        @close="open = false"
      />
      <v-card-text class="pt-4">
        <p class="directory-import__hint">{{ t("directory.importHint") }}</p>
        <div class="d-flex flex-wrap align-center ga-2 my-4">
          <input
            ref="input"
            hidden
            type="file"
            accept=".csv,.txt,text/csv"
            @change="picked"
          />
          <v-btn
            variant="outlined"
            prepend-icon="mdi-upload"
            :loading="reading"
            :disabled="importing"
            @click="input?.click()"
          >
            {{ t("directory.importChoose") }}
          </v-btn>
          <v-btn variant="text" prepend-icon="mdi-download-outline" @click="$emit('template')">
            {{ t("directory.importTemplate") }}
          </v-btn>
          <span class="directory-import__file">{{ fileName }}</span>
        </div>

        <v-alert v-if="problems.length > 0" type="warning" variant="tonal">
          <p class="mb-2">{{ t("directory.importProblems") }}</p>
          <ul class="directory-import__problems">
            <li v-for="(problem, index) in problems.slice(0, problemsShown)" :key="index">
              {{
                withNames(t("directory.importLine"), {
                  line: String(problem.line),
                  problem: t(`directory.importProblem.${problem.code}`)
                })
              }}
            </li>
          </ul>
          <p v-if="problems.length > problemsShown" class="mt-2 mb-0">
            {{
              withNames(t("directory.importMore"), {
                count: String(problems.length - problemsShown)
              })
            }}
          </p>
        </v-alert>
        <template v-else-if="preview">
          <v-alert
            v-if="preview.ignoredColumns.length > 0"
            type="warning"
            variant="tonal"
            class="mb-4"
          >
            {{
              withNames(t("directory.importIgnored"), {
                names: preview.ignoredColumns.join(", ")
              })
            }}
          </v-alert>
          <p class="mb-2">
            {{
              withNames(t("directory.importReady"), {
                count: String(preview.households.length)
              })
            }}
          </p>
          <v-checkbox
            v-for="household in preview.households"
            :key="household.line"
            v-model="chosen"
            :value="household.line"
            :label="householdName(household)"
            :messages="detail(household) ? [detail(household)] : []"
            :hide-details="!detail(household)"
            :disabled="importing"
            class="directory-import__household"
            density="compact"
            multiple
          />
        </template>
      </v-card-text>
      <AdminDialogActions
        :cancel-label="t('common.cancel')"
        :confirm-label="
          withNames(t('directory.importRun'), { count: String(chosen.length) })
        "
        :confirm-disabled="!ready || chosen.length === 0"
        :loading="importing"
        :error-message="errorMessage"
        @cancel="open = false"
        @confirm="$emit('run')"
      />
    </v-card>
  </v-dialog>
</template>

<style scoped>
.directory-import__hint,
.directory-import__file {
  margin: 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  overflow-wrap: anywhere;
}

.directory-import__household :deep(.v-input__details) {
  padding-inline: 32px 0;
}

.directory-import__problems {
  padding-left: 20px;
}
</style>
