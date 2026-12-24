import { nextTick, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

/**
 * `?create=1` opens the page's create drawer, so a "New ..." action on
 * another page (the dashboard) lands on the form, not on the list. The query
 * is dropped first, so reloading or going back does not open it again;
 * dropping it is a route change, which closes temporary drawers, so the
 * drawer opens once that has settled. `canCreate` false (no permission)
 * leaves the page on its list.
 */
export function useAdminCreateDeepLink(
  open: () => void,
  canCreate: () => boolean
) {
  const route = useRoute();
  const router = useRouter();

  watch(
    () => route.query.create,
    async (value) => {
      if (value !== "1") return;
      const { create: _create, ...query } = route.query;
      await router.replace({ query });
      await nextTick();
      if (canCreate()) open();
    },
    { immediate: true }
  );
}

/** The link a "New ..." action uses to open a page's create drawer. */
export function adminCreatePath(path: string) {
  return `${path}?create=1`;
}
