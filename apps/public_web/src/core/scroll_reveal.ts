import type { Directive } from "vue";

/**
 * `v-reveal` adds a short fade and lift to content that is already laid out
 * and visible (docs/web_design_system.md §8). Nothing is hidden up front: the
 * reveal plays only for an element that enters from below the viewport while
 * the visitor is scrolling. Content already on screen, a full-page capture,
 * print, no JavaScript and reduced motion all show the content as it is.
 * The optional value is the item's index in a row, for a small stagger.
 */

const revealingClass = "is-revealing";
const scrollWindowMs = 240;
const staggerStepMs = 45;
const staggerCapMs = 180;

let lastScrollAt = Number.NEGATIVE_INFINITY;
let tracking = false;
const observers = new WeakMap<HTMLElement, IntersectionObserver>();

function trackScrolling() {
  if (tracking) return;
  tracking = true;
  window.addEventListener(
    "scroll",
    () => {
      lastScrollAt = performance.now();
    },
    { passive: true }
  );
}

function canReveal(entry: IntersectionObserverEntry) {
  const enteringFromBelow = entry.boundingClientRect.top > window.innerHeight * 0.8;
  const scrolling = performance.now() - lastScrollAt < scrollWindowMs;
  return (
    enteringFromBelow &&
    scrolling &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function reveal(element: HTMLElement, index: number) {
  const delay = Math.min(Math.max(index, 0) * staggerStepMs, staggerCapMs);
  element.style.setProperty("--reveal-delay", `${delay}ms`);
  element.classList.add(revealingClass);
  element.addEventListener(
    "animationend",
    () => {
      element.classList.remove(revealingClass);
      element.style.removeProperty("--reveal-delay");
    },
    { once: true }
  );
}

function stopObserving(element: HTMLElement) {
  observers.get(element)?.disconnect();
  observers.delete(element);
}

export const vReveal: Directive<HTMLElement, number | undefined> = {
  mounted(element, binding) {
    if (typeof IntersectionObserver === "undefined") return;
    trackScrolling();
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.find((item) => item.isIntersecting);
      if (!entry) return;
      stopObserving(element);
      if (canReveal(entry)) reveal(element, binding.value ?? 0);
    });
    observer.observe(element);
    observers.set(element, observer);
  },
  unmounted(element) {
    stopObserving(element);
  }
};
