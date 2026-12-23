import "@mdi/font/css/materialdesignicons.css";
import "vuetify/styles";

import { adminPalette } from "@mbc/ui-tokens";
import { createVuetify } from "vuetify";

export const vuetify = createVuetify({
  theme: {
    defaultTheme: "walkWithLight",
    themes: {
      walkWithLight: {
        dark: false,
        colors: { ...adminPalette.light }
      },
      walkWithDark: {
        dark: true,
        colors: { ...adminPalette.dark }
      }
    }
  },
  defaults: {
    VCard: {
      elevation: 0,
      rounded: "xl"
    },
    VBtn: {
      elevation: 0,
      rounded: "lg"
    },
    VField: {
      rounded: "lg"
    },
    VTextField: {
      variant: "outlined",
      density: "comfortable"
    },
    VTextarea: {
      variant: "outlined",
      density: "comfortable"
    },
    VSelect: {
      variant: "outlined",
      density: "comfortable",
      menuProps: {
        maxHeight: 320
      }
    },
    VAutocomplete: {
      variant: "outlined",
      density: "comfortable",
      menuProps: {
        maxHeight: 320
      }
    },
    VCombobox: {
      variant: "outlined",
      density: "comfortable",
      menuProps: {
        maxHeight: 320
      }
    },
    VChip: {
      rounded: "pill"
    },
    VAlert: {
      rounded: "lg"
    },
    VDialog: {
      scrim: "rgba(9, 14, 11, 0.56)"
    },
    VMenu: {
      offset: 8
    },
    VTooltip: {
      openDelay: 250
    },
    VSnackbar: {
      rounded: "lg"
    }
  }
});
