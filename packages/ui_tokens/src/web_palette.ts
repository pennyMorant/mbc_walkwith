/**
 * Colour roles of the admin Web and the public Web
 * (docs/web_design_system.md §2). Every colour either app shows comes from
 * here; `contrast.test.ts` checks each text and background pair.
 */
export type WebColorRole =
  | "background"
  | "surface"
  | "surface-subtle"
  | "surface-hover"
  | "line"
  | "line-strong"
  | "text"
  | "text-2"
  | "text-3"
  | "accent"
  | "accent-hover"
  | "accent-soft"
  | "on-accent"
  | "success"
  | "success-soft"
  | "warning"
  | "warning-soft"
  | "danger"
  | "danger-soft"
  | "info"
  | "info-soft";

export type WebPalette = Readonly<Record<WebColorRole, string>>;

/** Neutral surfaces with one forest-green accent; dark mode is neutral grey. */
export const webPalette: Readonly<{ light: WebPalette; dark: WebPalette }> = {
  light: {
    background: "#f6f6f3",
    surface: "#ffffff",
    "surface-subtle": "#fafaf8",
    "surface-hover": "#f2f2ee",
    line: "#e6e6e1",
    "line-strong": "#8d8d86",
    text: "#1c1c1a",
    "text-2": "#55554f",
    "text-3": "#6b6b65",
    accent: "#2f6f4f",
    "accent-hover": "#275d42",
    "accent-soft": "#e6f0ea",
    "on-accent": "#ffffff",
    success: "#1d6e40",
    "success-soft": "#e5f3ea",
    warning: "#85570a",
    "warning-soft": "#fbf0db",
    danger: "#b42318",
    "danger-soft": "#fdebe9",
    info: "#2b5fa3",
    "info-soft": "#e7eef9"
  },
  dark: {
    background: "#111113",
    surface: "#18181b",
    "surface-subtle": "#1e1e22",
    "surface-hover": "#232328",
    line: "#2b2b30",
    "line-strong": "#6e6e76",
    text: "#ededec",
    "text-2": "#b4b4ae",
    "text-3": "#94948e",
    accent: "#6fbf8f",
    "accent-hover": "#86cba1",
    "accent-soft": "#1c3226",
    "on-accent": "#0b1f14",
    success: "#6fcf97",
    "success-soft": "#16301f",
    warning: "#f0b955",
    "warning-soft": "#36290f",
    danger: "#f59a8f",
    "danger-soft": "#3b1a17",
    info: "#8ab4f8",
    "info-soft": "#172640"
  }
};

export type PublicCreamRole =
  | "background"
  | "surface"
  | "surface-warm"
  | "line"
  | "text"
  | "text-2"
  | "text-3"
  | "accent"
  | "accent-hover"
  | "accent-soft"
  | "on-accent"
  | "gold";

export type PublicForestRole =
  | "background"
  | "surface"
  | "surface-raised"
  | "line"
  | "text"
  | "text-2"
  | "text-3"
  | "accent"
  | "accent-hover"
  | "on-accent"
  | "gold";

/**
 * The public Web: `cream` for the light page, `forest` for the dark first
 * screen and the footer. `gold` is for small ornaments and, on forest only,
 * the mission phrases; it is never text on cream.
 */
export const publicPalette: Readonly<{
  cream: Readonly<Record<PublicCreamRole, string>>;
  forest: Readonly<Record<PublicForestRole, string>>;
}> = {
  cream: {
    background: "#faf7f0",
    surface: "#ffffff",
    "surface-warm": "#f3eee3",
    line: "#e6dfcf",
    text: "#1f2a24",
    "text-2": "#4b564f",
    "text-3": "#5f6a63",
    accent: "#2f6f4f",
    "accent-hover": "#275d42",
    "accent-soft": "#e3eee6",
    "on-accent": "#ffffff",
    gold: "#b98a3a"
  },
  forest: {
    background: "#0b1a13",
    surface: "#10241a",
    "surface-raised": "#163024",
    line: "#28443a",
    text: "#f6f1e6",
    "text-2": "#c9cfc6",
    "text-3": "#a3ada4",
    accent: "#2f6f4f",
    "accent-hover": "#38805c",
    "on-accent": "#ffffff",
    gold: "#e7c983"
  }
};
