<script setup lang="ts">
import type { LifePost } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { lifeLabel, lifePostStatusTone } from "../life_post_presenters";
import LifePostMarkdownPreview from "./LifePostMarkdownPreview.vue";

defineProps<{
  post: LifePost;
  iconLabel: (iconName: string) => string;
  formatSchedule: (post: LifePost) => string;
}>();

const { t } = useI18n();
</script>

<template>
  <v-card class="mt-4 mb-5">
    <v-img v-if="post.imageUrl" :src="post.imageUrl" height="180" cover />
    <div class="pa-4">
      <div
        class="d-flex flex-column flex-sm-row align-start align-sm-center justify-space-between ga-4"
      >
        <div>
          <div class="section-heading">
            {{ t("life.preview") }}
          </div>
          <div class="text-caption text-medium-emphasis">
            {{ iconLabel(post.iconName) }} · {{ post.meta || t("lifePage.noMeta") }}
          </div>
          <div
            v-if="post.startsAt"
            class="text-caption text-medium-emphasis mt-1"
          >
            {{ formatSchedule(post) }}
          </div>
          <div v-if="post.location" class="text-caption text-medium-emphasis mt-1">
            {{ post.location }}
          </div>
        </div>
        <div class="d-flex flex-wrap align-center ga-2">
          <AdminStatusBadge
            :label="lifeLabel(t, 'status', post.status)"
            :tone="lifePostStatusTone(post.status)"
          />
          <v-chip size="small" variant="tonal">
            {{ lifeLabel(t, "visibility", post.visibility) }}
          </v-chip>
        </div>
      </div>
      <div class="text-body-1 font-weight-medium mt-4">
        {{ post.title }}
      </div>
      <LifePostMarkdownPreview
        class="mt-1"
        :markdown="post.body"
        :empty-text="t('life.noBody')"
        dense
      />
      <v-btn
        v-if="post.ctaUrl"
        class="mt-4"
        variant="outlined"
        prepend-icon="mdi-open-in-new"
      >
        {{ post.ctaLabel || t("Open link") }}
      </v-btn>
    </div>
  </v-card>
</template>
