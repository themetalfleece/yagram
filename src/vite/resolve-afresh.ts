import type { ResolvedConfig } from "vite";

/** How long a resolver is asked, in milliseconds: about as long as one page takes to load. */
const KEPT_FOR = 1000;

/**
 * Has Vite find a file that a style imports and that was written, moved or removed later. Its
 * resolver for those remembers where each was, or that it was nowhere, for as long as the server
 * runs. So a new one is made after a while, and when what this returns is called.
 */
export function resolveAfresh(config: ResolvedConfig): () => void {
  let forgetCount = 0;
  function forget() {
    forgetCount += 1;
  }
  // Another Vite, in a page of one's own, may be without it.
  if (
    config.command !== "serve" ||
    typeof config.createResolver !== "function"
  ) {
    return forget;
  }
  const createResolver = config.createResolver.bind(config);
  const createFresh: typeof createResolver = (options) => {
    let resolve = createResolver(options);
    let madeAt = Date.now();
    let madeAfter = forgetCount;
    return (...asked) => {
      const isOld = Math.abs(Date.now() - madeAt) > KEPT_FOR;
      if (isOld || madeAfter !== forgetCount) {
        resolve = createResolver(options);
        madeAt = Date.now();
        madeAfter = forgetCount;
      }
      return resolve(...asked);
    };
  };
  Object.assign(config, { createResolver: createFresh });
  return forget;
}
