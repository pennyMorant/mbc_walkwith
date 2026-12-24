import "./browser_globals";

import { plugin } from "bun";
import { createSSRApp, h, type Component, type Plugin, type VNodeChild } from "vue";
import * as sfc from "vue/compiler-sfc";
import { renderToString } from "vue/server-renderer";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";

const srcRoot = new URL("../../src/", import.meta.url).pathname;

// Compile single-file components on import so a test can render one to HTML.
plugin({
  name: "admin-vue-sfc",
  setup(build) {
    build.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
      const { descriptor } = sfc.parse(await Bun.file(path).text(), { filename: path });
      if (!descriptor.script && !descriptor.scriptSetup) {
        // A template-only component (AdminResponsiveTable).
        const template = sfc.compileTemplate({
          source: descriptor.template?.content ?? "",
          filename: path,
          id: Bun.hash(path).toString(16),
          ssr: true,
          ssrCssVars: []
        });
        return { contents: `${template.code}\nexport default { ssrRender };`, loader: "ts" };
      }
      const script = sfc.compileScript(descriptor, {
        id: Bun.hash(path).toString(16),
        inlineTemplate: true,
        genDefaultAs: "__component",
        templateOptions: { ssr: true, ssrCssVars: [] } as never
      });
      const contents = `${script.content.replaceAll('from "@/', `from "${srcRoot}`)}\nexport default __component;`;
      return { contents, loader: "ts" };
    });
  }
});

/** Server-render a component at a viewport width (Vuetify's display breakpoints follow it). */
export async function renderComponent(
  component: Component,
  options: {
    props?: Record<string, unknown>;
    slots?: Record<string, () => VNodeChild>;
    width?: number;
    /** Plugins the component needs, such as Vue Query for a picker. */
    plugins?: Plugin[];
  } = {}
) {
  const app = createSSRApp({
    render: () => h(component, options.props ?? {}, options.slots ?? {})
  });
  app.use(createVuetify({ components, ssr: { clientWidth: options.width ?? 1280 } }));
  for (const plugin of options.plugins ?? []) app.use(plugin);
  return renderToString(app);
}
