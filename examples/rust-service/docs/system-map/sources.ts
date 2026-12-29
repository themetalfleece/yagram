/** Finds the addresses of the Axum router. */
import type { Source } from "yagram";

const METHODS = /\b(any|delete|get|head|options|patch|post|put|trace)\(/g;

/** Every method of every `.route("/address", get(...).post(...))` of the router. */
export const ROUTES: Source = {
  find: ({ files, read }) =>
    files
      .filter((file) => file.endsWith(".rs"))
      .flatMap((file) => {
        const code = read(file);
        // The addresses of a nested router start with a prefix that stands somewhere else.
        if (code.includes(".nest(")) {
          throw new Error(
            `${file} nests a router. Have sources.ts put its prefix before each address.`
          );
        }
        return [
          ...code.matchAll(/\.route\(([^,]*),((?:(?!\.route\(|\n\})[^;])*)/g),
        ].flatMap(([text, address = "", handlers = ""]) => {
          const path = /^\s*"([^"]+)"$/.exec(address)?.[1];
          const methods = [...handlers.matchAll(METHODS)];
          // One that can't be read stops the check, so that no address is left out in silence.
          if (path === undefined) {
            throw new Error(`${file}: a route has no literal address.`);
          }
          if (methods.length === 0) {
            throw new Error(`${file}: the route ${path} names no method.`);
          }
          return methods.map(([, method = ""]) => ({
            name: `${method.toUpperCase()} ${path}`,
            text,
          }));
        });
      }),
};
