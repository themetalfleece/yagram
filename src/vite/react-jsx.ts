import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

/** What a component imports for its JSX, from the library that a `tsconfig.json` names. */
const RUNTIME =
  /^(?<library>(?:@[^/]+\/)?[^./@][^/]*)(?:\/[^/]+)*\/(?<runtime>jsx-(?:dev-)?runtime)$/;
/** Libraries with elements of their own, for where their package is not in a folder of packages. */
const WITH_OWN_ELEMENTS =
  /^(?:hono|preact|vue|solid-js|@solidjs\/.*|remix|inferno)$/;

const Manifest = z.object({
  dependencies: z.record(z.string(), z.unknown()).optional(),
  peerDependencies: z.record(z.string(), z.unknown()).optional(),
});

/** Whether a library's elements are React's: then its package asks for React, as Emotion's does. */
function isMadeOnReact({
  library,
  importer,
}: {
  library: string;
  importer: string;
}): boolean {
  for (
    let folder = dirname(importer);
    folder !== dirname(folder);
    folder = dirname(folder)
  ) {
    const file = join(folder, "node_modules", library, "package.json");
    if (existsSync(file)) {
      const { data } = Manifest.safeParse(
        JSON.parse(readFileSync(file, "utf8"))
      );
      return "react" in { ...data?.dependencies, ...data?.peerDependencies };
    }
  }
  return !WITH_OWN_ELEMENTS.test(library);
}

/**
 * React's own of what a component imports for its JSX, where the repository's `tsconfig.json` names
 * a library whose elements React cannot draw. The map's components are React's, whatever its app is
 * made with. Nothing for any other import.
 */
export function reactJsxFor({
  id,
  importer,
}: {
  id: string;
  importer: string;
}): string | undefined {
  const { library, runtime } = RUNTIME.exec(id)?.groups ?? {};
  if (
    library === undefined ||
    library === "react" ||
    isMadeOnReact({ library, importer })
  ) {
    return undefined;
  }
  return `react/${runtime}`;
}
