import "vuetify/styles";

import { adminVuetifyThemes } from "@mbc/ui-tokens";
import { watchEffect } from "vue";
import { createVuetify } from "vuetify";
import { aliases } from "vuetify/iconsets/mdi";
import { en, es, zhHans, zhHant } from "vuetify/locale";

import { useI18n } from "@/core/i18n/i18n";

import { adminIconSet } from "./icons";

// Colours come from the shared tokens; corners, borders and type from
// src/styles (docs/web_design_system.md §2).
export const vuetify = createVuetify({
  // The words Vuetify says itself, such as "Clear Capacity" to a screen reader.
  locale: { messages: { en, es, "zh-Hans": zhHans, "zh-Hant": zhHant } },
  icons: { defaultSet: "mdi", aliases, sets: { mdi: adminIconSet } },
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

watchEffect(() => {
  vuetify.locale.current.value = useI18n().locale.value;
});
