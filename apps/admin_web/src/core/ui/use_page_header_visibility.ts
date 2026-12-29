import { density } from "@mbc/ui-tokens";
import { onBeforeUnmount, onMounted, readonly, ref, type Ref } from "vue";

// Whether the current page's title is on screen. The page header says the
// title once; the shell repeats it in the top bar only on phones, and only
// after the header has scrolled under the bar, so the title is never read
// twice at the same time.
const headerInView = ref(true);

export const pageHeaderInView = readonly(headerInView);

export function setPageHeaderInView(value: boolean) {
  headerInView.value = value;
}

export function usePageHeaderVisibility(target: Ref<HTMLElement | null>) {
  let observer: IntersectionObserver | null = null;

  onMounted(() => {
    setPageHeaderInView(true);
    if (!target.value || typeof IntersectionObserver === "undefined") return;
    observer = new IntersectionObserver(
      ([entry]) => setPageHeaderInView(entry?.isIntersecting ?? true),
      { rootMargin: `-${density.toolbarHeight}px 0px 0px 0px` }
    );
    observer.observe(target.value);
  });

  onBeforeUnmount(() => {
    observer?.disconnect();
    observer = null;
    setPageHeaderInView(true);
  });
}
