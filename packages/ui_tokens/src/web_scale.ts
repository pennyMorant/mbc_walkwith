/**
 * Type, spacing, radius, shadow, motion and layout of the Web apps
 * (docs/web_design_system.md §2, §3, §8).
 */

/** Inter (bundled through `@fontsource-variable/inter`), then system Chinese fonts. */
export const webFontStack = [
  '"Inter Variable"',
  "Inter",
  '"PingFang SC"',
  '"Hiragino Sans GB"',
  '"Microsoft YaHei"',
  '"Noto Sans SC"',
  "system-ui",
  "-apple-system",
  '"Segoe UI"',
  "sans-serif"
].join(", ");

export type WebTypeStyle = Readonly<{ size: number; line: number; weight: number }>;

/** Admin type scale in px. Nothing is smaller than `caption`. */
export const adminType = {
  caption: { size: 13, line: 18, weight: 500 },
  table: { size: 14, line: 20, weight: 400 },
  body: { size: 15, line: 24, weight: 400 },
  section: { size: 16, line: 24, weight: 600 },
  title: { size: 24, line: 32, weight: 600 },
  stat: { size: 28, line: 34, weight: 600 }
} as const satisfies Record<string, WebTypeStyle>;

/** Public type scale: fixed sizes in px, headings as CSS clamp() values. */
export const publicType = {
  caption: { size: 15, line: 22, weight: 500 },
  body: { size: 17, line: 28, weight: 400 },
  lead: { size: 19, line: 30, weight: 400 },
  heading: "clamp(28px, 3.4vw, 40px)",
  display: "clamp(40px, 6vw, 72px)"
} as const;

/** The smallest font size either app may set (`check:web-style`). */
export const minimumFontSize = 13;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
  "4xl": 64
} as const;

export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  full: 999
} as const;

/** Only what floats over the page has a shadow. */
export const shadow = {
  light: "0 1px 2px rgba(20, 20, 18, 0.06), 0 12px 32px rgba(20, 20, 18, 0.12)",
  dark: "0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 32px rgba(0, 0, 0, 0.5)"
} as const;

export const motionTokens = {
  easeStandard: "cubic-bezier(0.2, 0, 0, 1)",
  easeEditorial: "cubic-bezier(0.22, 1, 0.36, 1)",
  durationFastMs: 150,
  durationBaseMs: 240,
  durationRevealMs: 540,
  staggerStepMs: 45,
  staggerCapMs: 220,
  spinnerDelayMs: 180
} as const;

/** Admin shell measures in px. */
export const density = {
  toolbarHeight: 56,
  navWidth: 248,
  navRailWidth: 64,
  panelInset: 8,
  pagePadding: 32,
  pagePaddingPhone: 16
} as const;
