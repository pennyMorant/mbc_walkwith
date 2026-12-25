import "./browser_globals";

import { beforeEach } from "bun:test";

import { useI18n } from "../../src/core/i18n/i18n";

// All test files share one i18n, and the order they run in differs between
// machines: a language one test picks must not reach the next.
beforeEach(() => useI18n().setLocale("en"));
