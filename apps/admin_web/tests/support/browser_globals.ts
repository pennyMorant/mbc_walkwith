// The few browser globals admin modules read when they load (i18n reads the
// stored locale and sets <html lang>; the API client reads the stored token).
const storage = new Map<string, string>();

export const testStorage = storage;

if (typeof globalThis.localStorage === "undefined") {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, String(value)),
      removeItem: (key: string) => void storage.delete(key),
      clear: () => storage.clear()
    }
  });
}

if (typeof globalThis.document === "undefined") {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: { documentElement: { lang: "" } }
  });
}

// vue-router sees a document, takes this for a browser and reads the history
// state on every navigation, also with a memory history.
if (typeof globalThis.history === "undefined") {
  Object.defineProperty(globalThis, "history", {
    configurable: true,
    writable: true,
    value: { state: {} }
  });
}

// Admin copy in tests reads in English unless a test picks another locale.
globalThis.localStorage.setItem("mbc_admin_locale", "en");
