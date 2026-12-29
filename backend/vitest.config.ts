import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/open_registration_setup.ts"],
    globalSetup: ["tests/postgres_global_setup.ts"]
  }
});
