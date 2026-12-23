export const adminThemeSeed = "#386a20";

export const cardRadius = 18;

export const density = {
  toolbarHeight: 64,
  navWidth: 260,
  navRailWidth: 72
} as const;

export const radiusScale = {
  control: 10,
  card: 16,
  dialog: 22,
  pill: 999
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

export const adminPalette = {
  light: {
    background: "#f5f7f4",
    surface: "#ffffff",
    "surface-bright": "#ffffff",
    "surface-light": "#eef2ec",
    "surface-variant": "#e4e9e1",
    "on-surface": "#181d19",
    "on-surface-variant": "#454c43",
    outline: "#72786e",
    "outline-variant": "#cfd5cb",
    primary: "#386a20",
    "on-primary": "#ffffff",
    "primary-container": "#d6f0c6",
    "on-primary-container": "#0f3802",
    secondary: "#526049",
    "secondary-container": "#dce7d0",
    "on-secondary-container": "#151e0e",
    info: "#2c618a",
    warning: "#946200",
    success: "#2b6b32",
    error: "#b81d1d"
  },
  dark: {
    background: "#0f1411",
    surface: "#161d19",
    "surface-bright": "#1f2923",
    "surface-light": "#1b241f",
    "surface-variant": "#243029",
    "on-surface": "#edf2ec",
    "on-surface-variant": "#b3bfb5",
    outline: "#7c887e",
    "outline-variant": "#2f3c34",
    primary: "#8cd472",
    "on-primary": "#0c2b04",
    "primary-container": "#234717",
    "on-primary-container": "#d6f0c6",
    secondary: "#b8c9ad",
    "secondary-container": "#33412c",
    "on-secondary-container": "#dce7d0",
    info: "#7ec0f0",
    warning: "#f2c15a",
    success: "#7dd485",
    error: "#f28b82"
  },
  chart: {
    light: ["#386a20", "#946200", "#2c618a", "#6e4c85", "#4c7a67"],
    dark: ["#8cd472", "#f2c15a", "#7ec0f0", "#c29be0", "#7ac9a7"]
  }
} as const;

export const publicPalette = {
  dark: {
    background: "#07110d",
    surface: "#0d1b14",
    "surface-bright": "#15291f",
    "surface-light": "#11231a",
    "surface-variant": "#1a3125",
    "on-surface": "#f8f2e4",
    "on-surface-variant": "#c6c1b3",
    outline: "#6e7d72",
    "outline-variant": "#273b30",
    primary: "#3d7656",
    "on-primary": "#ffffff",
    "primary-container": "#1f422f",
    "on-primary-container": "#d9eadf",
    secondary: "#d9b66d",
    "secondary-container": "#3f341d",
    "on-secondary-container": "#f6df9f",
    tertiary: "#72a6bf",
    "tertiary-container": "#1d3542",
    error: "#f28b82"
  }
} as const;
