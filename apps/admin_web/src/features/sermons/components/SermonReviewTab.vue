<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatGroup from "@/core/ui/AdminStatGroup.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { sermonReadinessTone, sermonReviewTotals } from "../sermon_presenters";

const props = defineProps<{
  reviewChecks: Array<{
    label: string;
    ok: boolean;
    detail: string;
  }>;
  ready: boolean;
  transcriptCharacters: number;
  outlineCount: number;
  referenceCount: number;
}>();

const { locale, t } = useI18n();
const totals = computed(() =>
  sermonReviewTotals(
    t,
    {
      transcriptCharacters: props.transcriptCharacters,
      outlineCount: props.outlineCount,
      referenceCount: props.referenceCount
    },
    locale.value
  )
);
</script>

<template>
  <div>
    <AdminSection
      :level="3"
      :title="t('Review readiness')"
      :description="ready ? t('Ready to publish') : t('Needs attention')"
    >
      <template #actions>
        <AdminStatusBadge
          :label="ready ? t('Ready') : t('Incomplete')"
          :tone="sermonReadinessTone(ready)"
        />
      </template>

      <v-list density="compact" class="sermon-review__checks pa-0">
        <v-list-item
          v-for="check in reviewChecks"
          :key="check.label"
          :title="check.label"
          :subtitle="check.detail"
        >
          <template #prepend>
            <v-icon
              size="18"
              :color="check.ok ? 'success' : 'warning'"
              :icon="
                check.ok
                  ? 'mdi-check-circle-outline'
                  : 'mdi-alert-circle-outline'
              "
            />
          </template>
        </v-list-item>
      </v-list>
    </AdminSection>

    <AdminStatGroup class="mt-6" :items="totals" />

    <v-alert v-if="!ready" type="warning" variant="tonal" class="mt-4">
      {{ t("Complete the checklist before publishing.") }}
    </v-alert>
  </div>
</template>

<style scoped>
.sermon-review__checks {
  background: transparent;
}
</style>
