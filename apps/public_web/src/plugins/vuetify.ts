import "@mdi/font/css/materialdesignicons.css";
import "vuetify/styles";

import { publicVuetifyThemes } from "@mbc/ui-tokens";
import { createVuetify } from "vuetify";

// Colours come from the shared tokens: forest for the first screen and the
// footer, cream for the page between (docs/web_design_system.md §2).
export const vuetify = createVuetify({
  theme: {
    defaultTheme: "publicForest",
    themes: publicVuetifyThemes
  },
  defaults: {
    // One button shape: radius 8 (docs/web_design_system.md §2).
    VBtn: {
      rounded: "lg",
      elevation: 0
    },
    VCard: {
      rounded: "lg",
      elevation: 0
    },
    VChip: {
      rounded: "pill"
    },
    // The scrim is the forest background, set in the dialog's theme.
    VDialog: {
      scrim: "background"
    },
    VMenu: {
      transition: "fade-transition"
    }
  }
});
