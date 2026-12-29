import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import vuetify from "vite-plugin-vuetify";

import { localeMessages } from "./locale_messages_plugin";

function normalizeBasePath(value: string | undefined) {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || trimmed === "/") {
    return "/";
  }

  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    base: normalizeBasePath(env.VITE_ADMIN_BASE_PATH),
    plugins: [
      vue(),
      localeMessages(),
      vuetify({
        autoImport: true
      })
    ],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
        "@mbc/ui-tokens": fileURLToPath(
          new URL("../../packages/ui_tokens/src/index.ts", import.meta.url)
        )
      }
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "content-tools": ["markdown-it", "qrcode"],
            "vue-framework": ["vue", "vue-router", "pinia", "@tanstack/vue-query"],
            vuetify: ["vuetify"]
          }
        }
      }
    },
    server: {
      host: "127.0.0.1",
      port: 5173
    }
  };
});
