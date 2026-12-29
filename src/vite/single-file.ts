import type { Plugin } from "vite";
import { LICENSES_FILE } from "./licenses.ts";

/** A script that neither ends its element nor opens a comment in it, which would hide its end. */
export function scriptText(code: string): string {
  return code
    .replace(/<\/(?=script)/gi, "<\\/")
    .replace(/<(?=!--|script)/gi, "\\x3c");
}

function styleText(code: string): string {
  return code.replace(/<\/(?=style)/gi, "<\\/");
}

/** Puts the page's script, styles, fonts and images into its HTML, so it is one file. */
export function singleFile(): Plugin {
  return {
    name: "yagram-single-file",
    enforce: "post",
    config: () => ({
      build: {
        assetsInlineLimit: () => true,
        cssCodeSplit: false,
        modulePreload: false,
        rolldownOptions: { output: { codeSplitting: false } },
      },
    }),
    generateBundle: {
      // After Vite's own, which fills in what an `import()` waits for.
      order: "post",
      handler(_, bundle) {
        const page = bundle["index.html"];
        if (page?.type !== "asset") {
          throw new Error("The build made no page.");
        }
        const tags: string[] = [];
        for (const [name, output] of Object.entries(bundle)) {
          if (output.type === "chunk") {
            tags.push(
              `<script type="module">${scriptText(output.code)}</script>`
            );
            delete bundle[name];
          } else if (name.endsWith(".css")) {
            tags.unshift(
              `<style>${styleText(output.source.toString())}</style>`
            );
            delete bundle[name];
          } else if (name === LICENSES_FILE) {
            const text = output.source.toString().replaceAll("<", "&lt;");
            tags.unshift(`<script type="text/plain">${text}</script>`);
            delete bundle[name];
          }
        }
        page.source = page.source
          .toString()
          .replace(/<script type="module"[^>]* src="[^"]*"><\/script>/, "")
          .replace(/<link rel="stylesheet"[^>]*>/, "")
          .replace("</head>", () => `${tags.join("\n")}\n</head>`);
      },
    },
  };
}
