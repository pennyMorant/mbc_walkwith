<script setup lang="ts">
import AppInvitationSection from "@/components/AppInvitationSection.vue";
import ChurchEntranceSection from "@/components/ChurchEntranceSection.vue";
import ContactFooter from "@/components/ContactFooter.vue";
import HeroSection from "@/components/HeroSection.vue";
import GallerySection from "@/components/GallerySection.vue";
import LandingLoadState from "@/components/LandingLoadState.vue";
import LandingLanguageMenu from "@/components/LandingLanguageMenu.vue";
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
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

const { locale, localeOptions, setLocale, t } = usePublicLocale();
const { content, hasError, isLoading, retry } = useLandingContent(locale);

const plan = computed(() => (content.value ? planLanding(content.value) : null));
const visitLabels = computed(() => ({
  group: t("visitDetails"),
  times: t("visitTimes"),
  address: t("visitAddress"),
  contact: t("visitContact")
}));
const scrollProgress = ref(0);
let rafId: number | null = null;

watch(content, (nextContent) => {
  if (!nextContent) {
    return;
  }
  applyLandingDocumentMetadata(
    document,
    createLandingDocumentMetadata(nextContent, window.location.href)
  );
}, { immediate: true });

function updateScrollProgress() {
  rafId = null;
  const scrollable =
    document.documentElement.scrollHeight - window.innerHeight;
  if (scrollable <= 0) {
    scrollProgress.value = 0;
    return;
  }
  scrollProgress.value = Math.min(1, Math.max(0, window.scrollY / scrollable));
}

function handleScroll() {
  if (rafId !== null) {
    return;
  }
  rafId = window.requestAnimationFrame(updateScrollProgress);
}

onMounted(() => {
  updateScrollProgress();
  window.addEventListener("scroll", handleScroll, { passive: true });
  window.addEventListener("resize", handleScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", handleScroll);
  window.removeEventListener("resize", handleScroll);
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
  }
});
</script>

<template>
  <MotionConfig reduced-motion="user">
    <v-app>
      <div
        v-if="content"
        class="landing-scroll-progress"
        aria-hidden="true"
      >
        <span
          class="landing-scroll-progress__bar"
          :style="{ transform: `scaleX(${scrollProgress})` }"
        />
      </div>

      <a
        v-if="content"
        class="landing-skip-link"
        href="#main-content"
      >
        {{ t("skipToContent") }}
      </a>

      <LandingLanguageMenu
        :current-locale="locale"
        :error-message="content && hasError ? t('refreshError') : ''"
        :is-loading="isLoading"
        :label="t('changeLanguage')"
        :options="localeOptions"
        :retry-label="t('retry')"
        @change="setLocale"
        @retry="retry"
      />

      <template v-if="content && plan">
        <v-main id="main-content" class="landing-main" tabindex="-1">
          <HeroSection
            :identity="content.identity"
            :hero="content.hero"
            :kicker="plan.heroKicker"
            :actions="plan.heroActions"
            :visit="plan.visit"
            :visit-labels="visitLabels"
          />
          <ServiceInfoSection
            v-if="plan.sections.has('service')"
            :service="content.service"
          />
          <MissionSection
            v-if="plan.sections.has('mission')"
            :mission="content.mission"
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
          <GallerySection
            v-if="plan.sections.has('gallery')"
            :gallery="content.gallery"
          />
          <PeopleSection
            v-if="plan.sections.has('people')"
            :people="content.people"
          />
          <ChurchEntranceSection
            v-if="plan.sections.has('new')"
            :entrance="content.entrance"
            :actions="plan.entranceActions"
          />
          <AppInvitationSection
            v-if="plan.sections.has('app')"
            :app="content.app"
            :actions="plan.appActions"
          />
          <ContactFooter
            :contact="content.contact"
            :links="plan.footerLinks"
            :footer-actions="plan.footerActions"
          />
        </v-main>
      </template>

      <v-main v-else>
        <LandingLoadState
          :error-message="t('loadingError')"
          :error-title="t('loadingErrorTitle')"
          :is-loading="isLoading"
          :loading-message="t('loadingMessage')"
          :loading-title="t('loadingTitle')"
          :retry-label="t('retry')"
          @retry="retry"
        />
      </v-main>
    </v-app>
  </MotionConfig>
</template>
