import { publicPalette, setThemeColor } from "@mbc/ui-tokens";
import { onBeforeUnmount, onMounted, ref } from "vue";

/**
 * Where the fixed top bar is: at the very top of the first screen
 * (transparent), over the first screen after a scroll (forest, so the hero
 * text never shows through), or over the cream page past the first screen.
 * The browser chrome on phones follows the same surface.
 */
export type NavSurface = "top" | "hero" | "page";

export function useNavSurface(heroId: string, navHeight: () => number) {
  const surface = ref<NavSurface>("top");
  let frame: number | null = null;

  function measure() {
    frame = null;
    const hero = document.getElementById(heroId);
    const pastHero = hero ? hero.getBoundingClientRect().bottom <= navHeight() : false;
    const next: NavSurface = pastHero ? "page" : window.scrollY > 4 ? "hero" : "top";
    if (next === surface.value) return;
    surface.value = next;
    setThemeColor(
      next === "page" ? publicPalette.cream.background : publicPalette.forest.background
    );
  }

  function schedule() {
    if (frame === null) frame = window.requestAnimationFrame(measure);
  }

  onMounted(() => {
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
  });

  onBeforeUnmount(() => {
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    if (frame !== null) window.cancelAnimationFrame(frame);
  });

  return { surface, remeasure: schedule };
}
