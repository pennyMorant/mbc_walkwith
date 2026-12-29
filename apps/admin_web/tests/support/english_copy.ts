import "./browser_globals";

import { beforeEach } from "bun:test";

import { type AppLocale, useI18n } from "../../src/core/i18n/i18n";
import { provideMessages } from "../../src/core/i18n/locale_messages";
import { messagesIn } from "../../src/core/i18n/messages";

// A browser loads one language; the tests have all four at hand.
for (const locale of ["en", "es", "zh-Hans", "zh-Hant"] satisfies AppLocale[]) {
  provideMessages(locale, messagesIn(locale));
}

// All test files share one i18n, and the order they run in differs between
// machines: a language one test picks must not reach the next.
beforeEach(() => useI18n().setLocale("en"));
