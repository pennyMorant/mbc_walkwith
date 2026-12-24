<script setup lang="ts">
import type {
  PublicLandingAction,
  PublicLandingContactSection
} from "@mbc/api-contracts";

import { actionRel, actionTarget } from "@/core/actions";

defineProps<{
  contact: PublicLandingContactSection;
  links: PublicLandingAction[];
  footerActions: PublicLandingAction[];
}>();
</script>

<template>
  <footer id="contact" class="contact-footer">
    <div>
      <p v-if="contact.eyebrow" class="eyebrow">{{ contact.eyebrow }}</p>
      <h2>{{ contact.title }}</h2>
      <p v-if="contact.body">{{ contact.body }}</p>
      <p v-if="contact.address.trim()" class="footer-address">
        <v-icon icon="mdi-map-marker-outline" size="18" />
        <span>{{ contact.address }}</span>
      </p>
    </div>

    <div v-if="links.length" class="footer-links">
      <a
        v-for="link in links"
        :key="link.id"
        :href="link.href"
        :target="actionTarget(link)"
        :rel="actionRel(link)"
      >
        <v-icon :icon="link.iconName" />
        {{ link.title }}
      </a>
    </div>

    <div class="footer-bottom">
      <span>{{ contact.copyright }}</span>
      <a
        v-for="action in footerActions"
        :key="action.id"
        :href="action.href"
        :target="actionTarget(action)"
        :rel="actionRel(action)"
      >
        {{ action.title }}
      </a>
    </div>
  </footer>
</template>
