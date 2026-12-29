import type { Plugin } from "vite";

import type { AppLocale } from "./src/core/i18n/i18n";
import { messagesIn } from "./src/core/i18n/messages";

const prefix = "virtual:admin-messages/";

/**
 * `virtual:admin-messages/es` and so on: the admin texts of one language.
 * The files keep the four languages of a text side by side; a browser
 * downloads only the one in use.
 */
export function localeMessages(): Plugin {
  return {
    name: "admin-locale-messages",
    resolveId: (id) => (id.startsWith(prefix) ? `\0${id}` : null),
    load(id) {
      if (!id.startsWith(`\0${prefix}`)) return null;
      const locale = id.slice(prefix.length + 1) as AppLocale;
      const json = JSON.stringify(messagesIn(locale));
      return `export default JSON.parse(${JSON.stringify(json)});`;
    }
  };
}
