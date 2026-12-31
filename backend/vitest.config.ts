import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // The Postgres tests take their time on a busy machine.
    testTimeout: 30_000,
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/open_registration_setup.ts"],
    globalSetup: ["tests/postgres_global_setup.ts"]
  }
});
