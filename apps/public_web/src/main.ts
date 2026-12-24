import "@fontsource-variable/inter";

import { injectTokenCss, publicPalette, publicTokenCss, setThemeColor } from "@mbc/ui-tokens";
import { createApp } from "vue";

import App from "./App.vue";
import { vuetify } from "./plugins/vuetify";
import "./styles/index.css";

injectTokenCss(publicTokenCss());
setThemeColor(publicPalette.forest.background);

createApp(App).use(vuetify).mount("#app");
