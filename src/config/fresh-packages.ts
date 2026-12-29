import { createRequire, registerHooks } from "node:module";
import { dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** What tells the modules of one reading from those of another, to Node, which makes each once. */
const MARK = "yagram";
const OWN = dirname(
  createRequire(import.meta.url).resolve("yagram/package.json")
);
const { cache } = createRequire(import.meta.url);

let readings = 0;
/** What was read, of which Node keeps by its path what is no ES module. */
const kept = new Set<string>();

/** The file of a module of the repository. An installed package, and this one, stay as they are. */
function fileOf(url: string): string | undefined {
  if (!url.startsWith("file:")) {
    return undefined;
  }
  const file = fileURLToPath(url);
  const isLeft =
    file.includes(`${sep}node_modules${sep}`) || file.startsWith(OWN + sep);
  return isLeft ? undefined : file;
}

/** The mark of the module that imports, or a new one where Vite does, for the config. */
function markFor({
  parent,
  reading,
}: {
  parent: string | undefined;
  reading: number;
}): string | undefined {
  if (parent === undefined || !URL.canParse(parent)) {
    return undefined;
  }
  const { pathname, searchParams } = new URL(parent);
  return pathname.includes("/vite/dist/node/")
    ? String(reading)
    : (searchParams.get(MARK) ?? undefined);
}

/**
 * Has Node read the packages of the repository that a config imports anew. Vite leaves those in
 * JavaScript to Node, which would give the ones it once read for as long as the server runs. Each file
 * is told to `note`.
 */
export async function withFreshPackages<Value>({
  note,
  read,
}: {
  note: (file: string) => void;
  read: () => Promise<Value>;
}): Promise<Value> {
  readings += 1;
  const reading = readings;
  for (const file of kept) {
    delete cache[file];
  }
  const hooks = registerHooks({
    resolve(name, context, next) {
      const found = next(name, context);
      const file = fileOf(found.url);
      if (file === undefined) {
        return found;
      }
      const isRequired = context.conditions.includes("require");
      const mark = isRequired
        ? undefined
        : markFor({ parent: context.parentURL, reading });
      if (mark === undefined && !isRequired) {
        return found;
      }
      note(file);
      kept.add(file);
      if (mark === undefined) {
        return found;
      }
      const url = new URL(found.url);
      url.searchParams.set(MARK, mark);
      return { ...found, url: url.href };
    },
  });
  try {
    return await read();
  } finally {
    hooks.deregister();
  }
}
