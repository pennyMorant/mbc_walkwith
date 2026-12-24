<script setup lang="ts">
import AppInvitationSection from "@/components/AppInvitationSection.vue";
import ChurchEntranceSection from "@/components/ChurchEntranceSection.vue";
import ContactFooter from "@/components/ContactFooter.vue";
import GallerySection from "@/components/GallerySection.vue";
import HeroSection from "@/components/HeroSection.vue";
import LandingLanguageMenu from "@/components/LandingLanguageMenu.vue";
import LandingLoadState from "@/components/LandingLoadState.vue";
import LandingNav from "@/components/LandingNav.vue";
import MissionSection from "@/components/MissionSection.vue";
import PeopleSection from "@/components/PeopleSection.vue";
import ScheduleSection from "@/components/ScheduleSection.vue";
import ServiceInfoSection from "@/components/ServiceInfoSection.vue";
import UpcomingEventsSection from "@/components/UpcomingEventsSection.vue";
import { useLandingContent } from "@/composables/use_landing_content";
import {
  applyLandingDocumentMetadata,
  createLandingDocumentMetadata
} from "@/core/document_metadata";
import { planLanding } from "@/core/landing_sections";
import { usePublicLocale } from "@/core/locale";
import { MotionConfig } from "motion-v";
import { computed, watch } from "vue";

const { locale, localeOptions, setLocale, t } = usePublicLocale();
const { content, hasError, isLoading, retry } = useLandingContent(locale);

const plan = computed(() => (content.value ? planLanding(content.value) : null));
const visitLabels = computed(() => ({
  group: t("visitDetails"),
  times: t("visitTimes"),
  address: t("visitAddress"),
  contact: t("visitContact")
}));
const serviceTimes = computed(() =>
  plan.value?.serviceTimesHref
    ? { href: plan.value.serviceTimesHref, label: t("visitTimes") }
    : null
);

watch(content, (nextContent) => {
  if (!nextContent) {
    return;
  }
  applyLandingDocumentMetadata(
    document,
    createLandingDocumentMetadata(nextContent, window.location.href)
  );
}, { immediate: true });
</script>

<template>
  <MotionConfig reduced-motion="user">
    <v-app>
      <template v-if="content && plan">
        <a class="landing-skip-link" href="#main-content">
          {{ t("skipToContent") }}
        </a>

        <LandingNav
          :identity="content.identity"
          :links="plan.nav.links"
          :primary="plan.nav.primary"
        >
          <template #language>
            <LandingLanguageMenu
              :current-locale="locale"
              :error-message="hasError ? t('refreshError') : ''"
              :is-loading="isLoading"
              :label="t('changeLanguage')"
              :options="localeOptions"
              :retry-label="t('retry')"
              @change="setLocale"
              @retry="retry"
            />
          </template>
        </LandingNav>

        <main id="main-content" class="landing-main" tabindex="-1">
          <HeroSection
            :hero="content.hero"
            :kicker="plan.heroKicker"
            :actions="plan.heroActions"
            :service-times="serviceTimes"
            :visit="plan.visit"
            :visit-labels="visitLabels"
          />
          <v-theme-provider theme="publicCream" class="landing-body" with-background>
            <ServiceInfoSection
              v-if="plan.sections.has('service')"
              :service="content.service"
            />
            <MissionSection
              v-if="plan.sections.has('mission')"
              :mission="content.mission"
            />
            <AppInvitationSection
              v-if="plan.sections.has('app')"
              :app="content.app"
              :actions="plan.appActions"
            />
            <ScheduleSection
              v-if="plan.sections.has('schedule')"
              :schedule="content.schedule"
            />
            <UpcomingEventsSection
              v-if="plan.sections.has('events')"
              :events="content.events"
              :locale="content.locale"
              :time-zone="content.timeZone"
            />
            <PeopleSection
              v-if="plan.sections.has('people')"
              :people="content.people"
            />
            <GallerySection
              v-if="plan.sections.has('gallery')"
              :gallery="content.gallery"
            />
            <ChurchEntranceSection
              v-if="plan.sections.has('new')"
              :entrance="content.entrance"
              :actions="plan.entranceActions"
            />
          </v-theme-provider>
        </main>

        <ContactFooter
          :app-actions="plan.appActions"
          :contact="content.contact"
          :current-locale="locale"
          :footer-actions="plan.footerActions"
          :links="plan.footerLinks"
          :locale-options="localeOptions"
          :visit="plan.visit"
          @change-locale="setLocale"
        />
      </template>

      <main v-else class="landing-main">
        <div class="landing-load-language">
          <LandingLanguageMenu
            :current-locale="locale"
            error-message=""
            :is-loading="isLoading"
            :label="t('changeLanguage')"
            :options="localeOptions"
            :retry-label="t('retry')"
            @change="setLocale"
            @retry="retry"
          />
        </div>
        <LandingLoadState
          :error-message="t('loadingError')"
          :error-title="t('loadingErrorTitle')"
          :is-loading="isLoading"
          :loading-message="t('loadingMessage')"
          :loading-title="t('loadingTitle')"
          :retry-label="t('retry')"
          @retry="retry"
        />
      </main>
    </v-app>
  </MotionConfig>
</template>
