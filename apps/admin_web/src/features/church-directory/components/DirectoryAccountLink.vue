<script setup lang="ts">
import type { DirectoryPerson } from "@mbc/api-contracts";
import { ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import { withNames } from "@/core/ui/use_confirm_action";

import { personName } from "../directory_models";

/** Which App account is this person's: a co-worker says so, nothing else does. */
defineProps<{
  person: DirectoryPerson;
  canPick: boolean;
  /** Whether this account may change it. */
  canEdit: boolean;
  disabled: boolean;
}>();
const emit = defineEmits<{ link: [memberId: string | null] }>();

const { t } = useI18n();
const picked = ref("");

function linkPicked() {
  if (picked.value) emit("link", picked.value);
  picked.value = "";
}
</script>

<template>
  <div class="directory-account">
    <div class="directory-account__title">{{ t("directory.account") }}</div>
    <div v-if="person.account" class="directory-account__row">
      <span class="directory-account__who">
        {{ person.account.displayName }}
        <span class="text-medium-emphasis">{{ person.account.email }}</span>
      </span>
      <v-btn
        v-if="canEdit"
        size="small"
        variant="text"
        :disabled="disabled"
        :aria-label="`${t('directory.accountUnlink')} · ${personName(person)}`"
        @click="$emit('link', null)"
      >
        {{ t("directory.accountUnlink") }}
      </v-btn>
    </div>
    <template v-else>
      <div
        v-if="person.suggestedAccount && canEdit"
        class="directory-account__row"
      >
        <span class="directory-account__who">
          {{
            withNames(t("directory.accountSuggested"), {
              name: person.suggestedAccount.displayName
            })
          }}
        </span>
        <v-btn
          size="small"
          variant="tonal"
          prepend-icon="mdi-link-variant"
          :disabled="disabled"
          :aria-label="`${t('directory.accountLink')} · ${personName(person)}`"
          @click="$emit('link', person.suggestedAccount!.id)"
        >
          {{ t("directory.accountLink") }}
        </v-btn>
      </div>
      <div v-if="canPick && canEdit" class="directory-account__row">
        <AdminMemberPicker
          v-model="picked"
          class="directory-account__picker"
          :label="t('directory.accountPick')"
          enabled
          :disabled="disabled"
          hide-details
        />
        <v-btn
          size="small"
          variant="tonal"
          :disabled="!picked || disabled"
          :aria-label="`${t('directory.accountLink')} · ${personName(person)}`"
          @click="linkPicked"
        >
          {{ t("directory.accountLink") }}
        </v-btn>
      </div>
      <span
        v-if="!canEdit || (!canPick && !person.suggestedAccount)"
        class="text-medium-emphasis"
      >
        {{ t("directory.accountNone") }}
      </span>
      <p class="directory-account__hint">{{ t("directory.accountHint") }}</p>
    </template>
  </div>
</template>

<style scoped>
.directory-account {
  display: grid;
  gap: var(--mbc-space-sm);
  font-size: var(--mbc-size-table);
}

.directory-account__title {
  font-weight: 500;
}

.directory-account__row {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-sm);
}

.directory-account__who,
.directory-account__picker {
  min-width: 0;
  flex: 1 1 auto;
  overflow-wrap: anywhere;
}

.directory-account__hint {
  margin: 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}
</style>
