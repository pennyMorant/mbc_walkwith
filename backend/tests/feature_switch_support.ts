import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { FeatureSwitches } from "../src/modules/settings/feature_switches.js";
import { InMemorySettingsRepository } from "../src/modules/settings/in-memory-settings.repository.js";

/**
 * Switches read from in-memory seed settings, where every switch is on.
 * Postgres tests use them too, so a test that turns a switch off in
 * Postgres never refuses another file's writes.
 */
export function seedFeatureSwitches() {
  return new FeatureSwitches(new InMemorySettingsRepository(new InMemoryAuditRepository()));
}
