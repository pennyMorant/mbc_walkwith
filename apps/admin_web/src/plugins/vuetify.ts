import "@mdi/font/css/materialdesignicons.css";
import "vuetify/styles";

import { adminVuetifyThemes } from "@mbc/ui-tokens";
import { createVuetify } from "vuetify";

// Colours come from the shared tokens; corners, borders and type from
// src/styles (docs/web_design_system.md §2).
export const vuetify = createVuetify({
  theme: {
    defaultTheme: "walkWithLight",
    themes: adminVuetifyThemes
  },
  defaults: {
    VCard: {
      elevation: 0
    },
    VBtn: {
      elevation: 0
    },
    VTextField: {
      variant: "outlined",
      density: "comfortable"
    },
    VTextarea: {
      variant: "outlined",
      density: "comfortable"
    },
    // Vuetify sizes the empty-state icon inline (96 by default), past the
    // stylesheet; the admin empty state is a 40 line icon in text-3.
    VEmptyState: {
      size: 40
    },
    VSelect: {
      variant: "outlined",
      density: "comfortable",
      menuIcon: "mdi-chevron-down",
      menuProps: {
        maxHeight: 320
      }
    },
    VAutocomplete: {
      variant: "outlined",
      density: "comfortable",
      menuIcon: "mdi-chevron-down",
      menuProps: {
        maxHeight: 320
      }
    },
    VCombobox: {
      variant: "outlined",
      density: "comfortable",
      menuIcon: "mdi-chevron-down",
      menuProps: {
        maxHeight: 320
      }
    },
    VDialog: {
      scrim: "rgba(17, 17, 19, 0.48)"
    },
    VMenu: {
      offset: 8
    },
    VTooltip: {
      openDelay: 250
    }
  }
});
