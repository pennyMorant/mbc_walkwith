import { webPalette, type WebPalette } from "./web_palette";

export type WebVuetifyTheme = { dark: boolean; colors: Record<string, string> };

/**
 * The Vuetify theme colours of the admin Web, mapped from the same roles the CSS
 * custom properties carry, so a Vuetify component and the app's own CSS never
 * disagree.
 */
function adminThemeColors(palette: WebPalette): Record<string, string> {
  return {
    background: palette.background,
    "on-background": palette.text,
    surface: palette.surface,
    "surface-bright": palette.surface,
    "surface-light": palette["surface-subtle"],
    "surface-variant": palette["surface-hover"],
    "on-surface": palette.text,
    "on-surface-variant": palette["text-2"],
    outline: palette["line-strong"],
    "outline-variant": palette.line,
    primary: palette.accent,
    "on-primary": palette["on-accent"],
    "primary-darken-1": palette["accent-hover"],
    "primary-container": palette["accent-soft"],
    "on-primary-container": palette.accent,
    secondary: palette["text-2"],
    "on-secondary": palette.surface,
    "secondary-container": palette["surface-hover"],
    "on-secondary-container": palette.text,
    success: palette.success,
    warning: palette.warning,
    error: palette.danger,
    info: palette.info
  };
}

export const adminVuetifyThemes: Record<"walkWithLight" | "walkWithDark", WebVuetifyTheme> = {
  walkWithLight: { dark: false, colors: adminThemeColors(webPalette.light) },
  walkWithDark: { dark: true, colors: adminThemeColors(webPalette.dark) }
};
