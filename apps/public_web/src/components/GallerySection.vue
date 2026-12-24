<script setup lang="ts">
import type { PublicLandingGallerySection } from "@mbc/api-contracts";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import LandingMediaImage from "@/components/LandingMediaImage.vue";
import LandingSectionHeading from "@/components/LandingSectionHeading.vue";
import { stepGalleryIndex } from "@/core/gallery_navigation";
import { usePublicLocale } from "@/core/locale";
import { vReveal } from "@/core/scroll_reveal";

const props = defineProps<{ gallery: PublicLandingGallerySection }>();
const selectedIndex = ref(-1);
let touchStartX = 0;
let touchStartY = 0;

const dialogOpen = computed({
  get: () => selectedIndex.value >= 0,
  set: (open: boolean) => {
    if (!open) {
      selectedIndex.value = -1;
    }
  }
});
const selectedItem = computed(() => props.gallery.items[selectedIndex.value] ?? null);
const photoCounter = computed(() =>
  selectedIndex.value >= 0 ? `${selectedIndex.value + 1} / ${props.gallery.items.length}` : ""
);
const { t } = usePublicLocale();

function openPhoto(index: number) {
  selectedIndex.value = index;
}

function photoLabel(index: number) {
  const item = props.gallery.items[index];
  const description = item?.altText || item?.title;
  return description ? `${t("viewPhoto")}: ${description}` : `${t("viewPhoto")} ${index + 1}`;
}

function stepPhoto(direction: -1 | 1) {
  selectedIndex.value = stepGalleryIndex(
    selectedIndex.value,
    props.gallery.items.length,
    direction
  );
}

function handleTouchStart(event: TouchEvent) {
  const touch = event.changedTouches[0];
  if (!touch) return;
  touchStartX = touch.clientX;
  touchStartY = touch.clientY;
}

function handleTouchEnd(event: TouchEvent) {
  if (props.gallery.items.length < 2) return;
  const touch = event.changedTouches[0];
  if (!touch) return;
  const dx = touch.clientX - touchStartX;
  const dy = touch.clientY - touchStartY;
  if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    stepPhoto(dx < 0 ? 1 : -1);
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (!dialogOpen.value || props.gallery.items.length < 2) {
    return;
  }
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    stepPhoto(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    stepPhoto(1);
  }
}

onMounted(() => window.addEventListener("keydown", handleKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", handleKeydown));
</script>

<template>
  <section id="gallery" class="landing-section gallery-section">
    <div class="landing-column">
      <LandingSectionHeading
        v-reveal
        :eyebrow="gallery.eyebrow"
        :title="gallery.title"
        :body="gallery.body"
      />

      <ul class="gallery-grid">
        <li v-for="(item, index) in gallery.items" :key="item.id" v-reveal="index % 3">
          <button
            class="gallery-item"
            type="button"
            :aria-label="photoLabel(index)"
            @click="openPhoto(index)"
          >
            <span class="gallery-item__frame">
              <LandingMediaImage
                :src="item.imageUrl"
                :alt="item.altText || item.title || photoLabel(index)"
                :width="960"
                :height="720"
              />
            </span>
            <span v-if="item.title || item.body" class="gallery-item__caption">
              <strong v-if="item.title">{{ item.title }}</strong>
              <span v-if="item.body">{{ item.body }}</span>
            </span>
          </button>
        </li>
      </ul>
    </div>

    <v-dialog
      v-model="dialogOpen"
      class="gallery-viewer-overlay"
      :aria-label="gallery.title || t('viewPhoto')"
      max-width="1120"
      scroll-strategy="block"
    >
      <v-card v-if="selectedItem" class="gallery-viewer">
        <v-btn
          class="gallery-viewer__close"
          icon="mdi-close"
          :aria-label="t('closePhoto')"
          :title="t('closePhoto')"
          variant="text"
          @click="dialogOpen = false"
        />

        <div
          class="gallery-viewer__stage"
          @touchstart.passive="handleTouchStart"
          @touchend.passive="handleTouchEnd"
        >
          <v-btn
            v-if="gallery.items.length > 1"
            class="gallery-viewer__nav gallery-viewer__nav--previous"
            icon="mdi-chevron-left"
            :aria-label="t('previousPhoto')"
            :title="t('previousPhoto')"
            variant="tonal"
            @click="stepPhoto(-1)"
          />
          <LandingMediaImage
            :src="selectedItem.imageUrl"
            :alt="selectedItem.altText || selectedItem.title || photoLabel(selectedIndex)"
            :width="1600"
            :height="1200"
            loading="eager"
          />
          <v-btn
            v-if="gallery.items.length > 1"
            class="gallery-viewer__nav gallery-viewer__nav--next"
            icon="mdi-chevron-right"
            :aria-label="t('nextPhoto')"
            :title="t('nextPhoto')"
            variant="tonal"
            @click="stepPhoto(1)"
          />
        </div>

        <div class="gallery-viewer__caption">
          <div class="gallery-viewer__meta">
            <strong v-if="selectedItem.title">{{ selectedItem.title }}</strong>
            <span v-if="gallery.items.length > 1" class="gallery-viewer__counter">
              {{ photoCounter }}
            </span>
          </div>
          <span v-if="selectedItem.body">{{ selectedItem.body }}</span>
        </div>
      </v-card>
    </v-dialog>
  </section>
</template>
