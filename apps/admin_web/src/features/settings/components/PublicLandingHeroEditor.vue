<script setup lang="ts">
import type { PublicLandingHeroSetting } from "@mbc/api-contracts";

import { useChurchName } from "@/core/query/use_church_name";
import MediaImagePicker from "./MediaImagePicker.vue";

const model = defineModel<PublicLandingHeroSetting>({ required: true });
const churchName = useChurchName();
</script>

<template>
  <MediaImagePicker v-model="model.imageMediaId" :alt-text="churchName" />
</template>
