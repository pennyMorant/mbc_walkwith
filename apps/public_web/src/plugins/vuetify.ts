import "@mdi/font/css/materialdesignicons.css";
import "vuetify/styles";

import { publicPalette } from "@mbc/ui-tokens";
import { createVuetify } from "vuetify";

export const vuetify = createVuetify({
  theme: {
    defaultTheme: "publicDark",
    themes: {
      publicDark: {
        dark: true,
        colors: {
          ...publicPalette.dark
        }
      },
      publicLight: {
        dark: false,
        colors: {
          background: "#fbfaf6",
          surface: "#ffffff",
          primary: "#315f45",
          "primary-container": "#d9eadf",
          secondary: "#6f5b35",
          "secondary-container": "#f2dfb9",
          tertiary: "#345d73",
          "tertiary-container": "#d9e8ef",
          error: "#ba1a1a"
        }
      }
    }
  },
  defaults: {
    VBtn: {
      rounded: "pill",
      elevation: 0
    },
    VCard: {
      rounded: "lg",
      elevation: 0
    },
    VChip: {
      rounded: "pill"
    },
    VDialog: {
      scrim: "rgba(5, 9, 7, 0.78)"
    },
    VMenu: {
      transition: "fade-transition"
    }
  }
});
