import { publicPalette, webPalette, type WebPalette } from "./web_palette";
import { adminType, density, motionTokens, publicType, radius, shadow, space, webFontStack } from "./web_scale";

/**
 * The tokens as CSS custom properties (`--mbc-*`), the form the apps' CSS
 * reads them in; `injectTokenCss` adds them before the app mounts.
 */

function declarations(entries: Record<string, string | number>, prefix: string): string {
  return Object.entries(entries)
    .map(([name, value]) => `${prefix}${name}: ${value};`)
    .join("");
}

function px(values: Record<string, number>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, `${value}px`]));
}

function sharedDeclarations(): string {
  return [
    `--mbc-font-sans: ${webFontStack};`,
    declarations(px(space), "--mbc-space-"),
    declarations(px(radius), "--mbc-radius-"),
    `--mbc-ease-standard: ${motionTokens.easeStandard};`,
    `--mbc-ease-editorial: ${motionTokens.easeEditorial};`,
    `--mbc-duration-fast: ${motionTokens.durationFastMs}ms;`,
    `--mbc-duration-base: ${motionTokens.durationBaseMs}ms;`
  ].join("");
}

function colorDeclarations(palette: WebPalette): string {
  return declarations(palette, "--mbc-");
}

/** Admin: the light roles on `:root`, the dark ones under `data-theme="dark"`. */
export function adminTokenCss(): string {
  const type = Object.entries(adminType)
    .map(
      ([name, style]) =>
        `--mbc-size-${name}: ${style.size}px;--mbc-leading-${name}: ${style.line}px;--mbc-weight-${name}: ${style.weight};`
    )
    .join("");
  const layout = declarations(
    px({
      "toolbar-height": density.toolbarHeight,
      "nav-width": density.navWidth,
      "nav-rail-width": density.navRailWidth,
      "panel-inset": density.panelInset,
      "page-padding": density.pagePadding,
      "page-padding-phone": density.pagePaddingPhone
    }),
    "--mbc-"
  );
  return [
    `:root{${sharedDeclarations()}${type}${layout}${colorDeclarations(webPalette.light)}--mbc-shadow-overlay: ${shadow.light};}`,
    `:root[data-theme="dark"]{${colorDeclarations(webPalette.dark)}--mbc-shadow-overlay: ${shadow.dark};}`
  ].join("\n");
}

/** Public: cream and forest roles side by side; a section picks its pair. */
export function publicTokenCss(): string {
  const type = [
    `--mbc-public-size-caption: ${publicType.caption.size}px;--mbc-public-leading-caption: ${publicType.caption.line}px;`,
    `--mbc-public-size-body: ${publicType.body.size}px;--mbc-public-leading-body: ${publicType.body.line}px;`,
    `--mbc-public-size-lead: ${publicType.lead.size}px;--mbc-public-leading-lead: ${publicType.lead.line}px;`,
    `--mbc-public-heading: ${publicType.heading};`,
    `--mbc-public-display: ${publicType.display};`
  ].join("");
  return `:root{${sharedDeclarations()}${type}${declarations(publicPalette.cream, "--mbc-cream-")}${declarations(publicPalette.forest, "--mbc-forest-")}--mbc-shadow-overlay: ${shadow.light};}`;
}

/** Adds (or replaces) the token style element in the document head. */
export function injectTokenCss(css: string, id = "mbc-tokens"): void {
  if (typeof document === "undefined") {
    return;
  }
  let element = document.getElementById(id) as HTMLStyleElement | null;
  if (!element) {
    element = document.createElement("style");
    element.id = id;
    document.head.prepend(element);
  }
  element.textContent = css;
}

/** The browser chrome on phones takes the page's background colour. */
export function setThemeColor(color: string): void {
  if (typeof document === "undefined") {
    return;
  }
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
  }
  meta.content = color;
}
