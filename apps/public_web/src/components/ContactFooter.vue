<script setup lang="ts">
import type {
  PublicLandingAction,
  PublicLandingContactSection,
  SupportedLocale
} from "@mbc/api-contracts";
import { computed } from "vue";

import { actionRel, actionTarget } from "@/core/actions";
import type { LandingVisit } from "@/core/landing_sections";
import { usePublicLocale, type PublicLocaleOption } from "@/core/locale";

// The "contact" destination. The church's facts repeat here (time, address
// and map, phone, email), with the social links, the App links, the language
// and the way back to the top, each under a small label.
const props = defineProps<{
  appActions: PublicLandingAction[];
  contact: PublicLandingContactSection;
  currentLocale: SupportedLocale;
  footerActions: PublicLandingAction[];
  links: PublicLandingAction[];
  localeOptions: PublicLocaleOption[];
  visit: LandingVisit;
}>();

defineEmits<{ changeLocale: [locale: SupportedLocale] }>();

const { t } = usePublicLocale();
const hasVisit = computed(() =>
  Boolean(props.visit.times.length || props.visit.address || props.visit.directions)
);
const contactLinks = computed(() => [...props.visit.contacts, ...props.links]);

function linkIcon(action: PublicLandingAction) {
  return action.kind === "external_link" ? "mdi-arrow-top-right" : null;
}
</script>

<template>
  <footer id="contact" class="site-footer">
    <div class="landing-column">
      <div class="site-footer__identity">
        <h2 class="site-footer__name">{{ contact.title }}</h2>
        <p v-if="contact.body.trim()" class="site-footer__body">{{ contact.body }}</p>
      </div>

      <div class="site-footer__columns">
        <div v-if="hasVisit" class="site-footer__group">
          <h3 class="site-footer__label">{{ t("visitDetails") }}</h3>
          <p v-for="fact in visit.times" :key="fact.id" class="site-footer__value">
            {{ fact.label }}
          </p>
          <p v-if="visit.address" class="site-footer__value">{{ visit.address }}</p>
          <a
            v-if="visit.directions"
            class="site-footer__link"
            :href="visit.directions.href"
            :target="actionTarget(visit.directions)"
            :rel="actionRel(visit.directions)"
          >
            <span>{{ visit.directions.title }}</span>
            <v-icon icon="mdi-arrow-top-right" size="20" aria-hidden="true" />
          </a>
        </div>

        <div v-if="contactLinks.length" class="site-footer__group">
          <h3 class="site-footer__label">{{ t("visitContact") }}</h3>
          <a
            v-for="link in contactLinks"
            :key="link.id"
            class="site-footer__link"
            :href="link.href"
            :target="actionTarget(link)"
            :rel="actionRel(link)"
          >
            <span v-if="link.subtitle && link.kind !== 'external_link'" class="visually-hidden">
              {{ link.subtitle }}:
            </span>
            <span>{{ link.title }}</span>
            <v-icon v-if="linkIcon(link)" :icon="linkIcon(link)!" size="20" aria-hidden="true" />
          </a>
        </div>

        <div v-if="appActions.length" class="site-footer__group">
          <h3 class="site-footer__label">{{ t("navApp") }}</h3>
          <a
            v-for="action in appActions"
            :key="action.id"
            class="site-footer__link"
            :href="action.href"
            :target="actionTarget(action)"
            :rel="actionRel(action)"
          >
            <span>{{ action.title }}</span>
            <v-icon v-if="linkIcon(action)" :icon="linkIcon(action)!" size="20" aria-hidden="true" />
          </a>
        </div>

        <div
          class="site-footer__group site-footer__group--language"
          role="group"
          aria-labelledby="footer-language"
        >
          <h3 id="footer-language" class="site-footer__label">{{ t("footerLanguage") }}</h3>
          <button
            v-for="option in localeOptions"
            :key="option.value"
            class="site-footer__language"
            type="button"
            :lang="option.value"
            :aria-pressed="option.value === currentLocale"
            @click="$emit('changeLocale', option.value)"
          >
            {{ option.title }}
          </button>
        </div>
      </div>

      <div class="site-footer__bottom">
        <p v-if="contact.copyright.trim()" class="site-footer__copyright">
          {{ contact.copyright }}
        </p>
        <a
          v-for="action in footerActions"
          :key="action.id"
          class="site-footer__link site-footer__link--quiet"
          :href="action.href"
          :target="actionTarget(action)"
          :rel="actionRel(action)"
        >
          <span>{{ action.title }}</span>
          <v-icon :icon="action.iconName" size="20" aria-hidden="true" />
        </a>
      </div>
    </div>
  </footer>
</template>
