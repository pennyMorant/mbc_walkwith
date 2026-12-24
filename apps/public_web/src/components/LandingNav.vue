<script setup lang="ts">
import type { PublicLandingAction, PublicLandingIdentity } from "@mbc/api-contracts";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

import { useNavSurface } from "@/composables/use_nav_surface";
import { actionRel, actionTarget } from "@/core/actions";
import type { LandingNavLink, LandingNavLinkId } from "@/core/landing_sections";
import { usePublicLocale } from "@/core/locale";

const props = defineProps<{
  identity: PublicLandingIdentity;
  links: LandingNavLink[];
  primary: PublicLandingAction | null;
}>();

const linkLabels: Record<LandingNavLinkId, string> = {
  visit: "navVisit",
  about: "navAbout",
  app: "navApp",
  contact: "navContact"
};

const { t } = usePublicLocale();
const header = ref<HTMLElement | null>(null);
const menuButton = ref<HTMLButtonElement | null>(null);
const menuOpen = ref(false);
const { surface, remeasure } = useNavSurface("top", () => header.value?.offsetHeight ?? 0);
const wide = typeof window === "undefined" ? null : window.matchMedia("(min-width: 768px)");

function closeMenu(returnFocus = false) {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  if (returnFocus) menuButton.value?.focus();
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") closeMenu(true);
}

function handlePointerDown(event: PointerEvent) {
  if (header.value && !header.value.contains(event.target as Node)) closeMenu();
}

function handleWidthChange() {
  if (wide?.matches) closeMenu();
}

// New content, such as another language, moves the end of the first screen
// without a scroll event.
watch(() => props.identity, remeasure, { flush: "post" });

watch(menuOpen, (open) => {
  if (open) {
    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("pointerdown", handlePointerDown);
  } else {
    document.removeEventListener("keydown", handleKeydown);
    document.removeEventListener("pointerdown", handlePointerDown);
  }
});

onMounted(() => wide?.addEventListener("change", handleWidthChange));
onBeforeUnmount(() => {
  wide?.removeEventListener("change", handleWidthChange);
  document.removeEventListener("keydown", handleKeydown);
  document.removeEventListener("pointerdown", handlePointerDown);
});
</script>

<template>
  <header
    ref="header"
    class="landing-nav"
    :class="[`landing-nav--${surface}`, { 'is-menu-open': menuOpen }]"
  >
    <div class="landing-nav__bar landing-column">
      <a class="landing-nav__brand" href="#top" @click="closeMenu()">
        <img :src="identity.logoUrl" alt="" width="40" height="40" />
        <span class="landing-nav__name" translate="no">{{ identity.name }}</span>
      </a>

      <nav class="landing-nav__links" :aria-label="t('navLabel')">
        <a
          v-for="link in links"
          :key="link.id"
          class="landing-nav__link"
          :href="link.href"
        >
          {{ t(linkLabels[link.id]) }}
        </a>
      </nav>

      <div class="landing-nav__actions">
        <slot name="language" />
        <v-btn
          v-if="primary"
          class="landing-nav__primary"
          :href="primary.href"
          :target="actionTarget(primary)"
          :rel="actionRel(primary)"
          color="primary"
          variant="flat"
          @click="closeMenu()"
        >
          {{ primary.title }}
        </v-btn>
        <button
          v-if="links.length"
          ref="menuButton"
          class="landing-nav__menu-button"
          type="button"
          aria-controls="landing-nav-menu"
          :aria-expanded="menuOpen"
          :aria-label="menuOpen ? t('closeMenu') : t('openMenu')"
          @click="menuOpen = !menuOpen"
        >
          <v-icon :icon="menuOpen ? 'mdi-close' : 'mdi-menu'" aria-hidden="true" />
        </button>
      </div>
    </div>

    <Transition name="landing-menu">
      <nav
        v-show="menuOpen"
        id="landing-nav-menu"
        class="landing-nav__menu"
        :aria-label="t('navLabel')"
      >
        <a
          v-for="link in links"
          :key="link.id"
          class="landing-nav__menu-link"
          :href="link.href"
          @click="closeMenu()"
        >
          <span>{{ t(linkLabels[link.id]) }}</span>
          <v-icon icon="mdi-arrow-right" size="20" aria-hidden="true" />
        </a>
      </nav>
    </Transition>
  </header>
</template>
