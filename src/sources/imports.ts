import { posix } from "node:path";
import { EXPRESSION, STRING, withoutComments } from "../code/comments.ts";
import type { Alias } from "./aliases.ts";
import type { IsThere, Places } from "./places.ts";

/**
 * A quoted text, after what imports it: `import x from`, `export * from`, `import`, `import(` or
 * `require(`, or the address of a worker beside the module. The `from` of a query, as a method or in
 * SQL, has no `import` before it, and the `@import` of a style is none.
 */
const QUOTED =
  /((?<![\w$@]|(?<!\.\.)\.)(?:(?:import|export)\b(?:(?!\b(?:import|export)\b)[\w\p{L}$*{},\s])*\bfrom|import|(?:import|require(?:\.resolve|\.context)?)\s*\(|import\.meta\.glob\s*(?:<[^"'`]*>\s*)?\(|new\s+URL\s*\((?=\s*["'`]\.))\s*)?["'`]([^"'`\s]+)["'`]/gu;

/** Several patterns of files at once. */
const GLOBS = /\bimport\.meta\.glob\s*(?:<[^"'`]*>\s*)?\(\s*\[([^\]]*)\]/g;

/** What holds text. A regular expression can hold a quote, which would open a string of its own. */
const TEXT = new RegExp(`${EXPRESSION.source}|${STRING.source}`, "g");

/** A template that imports something itself: `${await import("./page")}`. */
const IMPORTS_ITSELF = /\$\{[^}]*\b(?:import|require)\s*\(/;

/** Whether a string shows code that imports something, as in a page of documentation or a generator. */
function isShownCode(string: string): boolean {
  const isMade = string.startsWith("`") && IMPORTS_ITSELF.test(string);
  return (
    !isMade &&
    /^["'`]/.test(string) &&
    [...string.slice(1, -1).replaceAll("\\", "").matchAll(QUOTED)].some(
      ([, lead]) => lead !== undefined
    )
  );
}

/**
 * What a module of JavaScript or TypeScript imports, without the `?raw` that a bundler reads. Of a path
 * that is put together or stands for many, it is the folder that is known: `../pages/` of
 * `../pages/${name}`. A link such as `to="../orders"` looks the same and is none.
 */
export function importsIn({
  file,
  text,
}: {
  file: string;
  text: string;
}): string[] {
  // What a template shows is no code, and `/api/*` in it opens no comment.
  const scripts = /\.(?:vue|svelte)$/.test(file)
    ? [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
        .map(([, script = ""]) => script)
        .join("\n")
    : text;
  const code = withoutComments({
    text: scripts,
    hasHashComments: false,
  }).replace(TEXT, (string) => (isShownCode(string) ? '""' : string));
  const single = [...code.matchAll(QUOTED)].flatMap(([, lead, path = ""]) =>
    lead === undefined ? [] : [path]
  );
  const listed = [...code.matchAll(GLOBS)].flatMap(([, list = ""]) =>
    [...list.matchAll(/["'`]([^"'`\s]+)["'`]/g)].map(([, path = ""]) => path)
  );
  return [...single, ...listed.filter((path) => !path.startsWith("!"))].flatMap(
    (path) => {
      const known = path
        .replace(/(?<=.)\?.*$/, "")
        .replace(/\/[^/]*(?:\$\{|\*).*$/, "/");
      return /\$\{|\*/.test(known) ? [] : [known];
    }
  );
}

/** The package an import is of: `@scope/ui` for `@scope/ui/button`. */
export function packageOf(path: string): string {
  return path
    .split("/")
    .slice(0, path.startsWith("@") ? 2 : 1)
    .join("/");
}

/** Whether an import has nothing before its path: it is from the module's own folder. */
export function isRelative(path: string): boolean {
  return /^\.\.?(?:\/|$)/.test(path);
}

/** What an import can start with that no package can be called, so it is of an alias. */
export const NO_PACKAGE = /^(?:@\/|[~$#])/;

/** Where the aliases of an import can lead, from the repository's root, in the order to look. */
export function placesOfAlias({
  path,
  aliases,
}: {
  path: string;
  /** The longest first, since `@/ui/` says more than `@/`. */
  aliases: Alias[];
}): { start: string; file: string; by: string | undefined }[] {
  return aliases
    .filter(({ start, isWhole }) =>
      isWhole ? path === start : path.startsWith(start)
    )
    .map(({ start, before, after, by }) => ({
      start,
      by,
      file: posix.join(before + path.slice(start.length) + after),
    }));
}

/**
 * The folders an alias can stand for by one import of it: `@components/Card` is of a folder
 * `components` with a `Card`, beside the module or over it. The nearest is first.
 */
export function candidatesOf({
  path,
  from,
  isThere,
}: {
  path: string;
  from: string;
  isThere: IsThere;
}): string[] {
  const [alias = "", ...rest] = path.split("/");
  const word = alias.replace(/^[@~#$]+/, "");
  const found: string[] = [];
  for (let base = posix.dirname(from); ; base = posix.dirname(base)) {
    // `Components` stands for `components` as often as not.
    const place = [word, word.toLowerCase()]
      .map((name) => posix.join(base, name))
      .find((each) => isThere(posix.join(each, ...rest)));
    if (place !== undefined) {
      found.push(place);
    }
    if (base === ".") {
      return found;
    }
  }
}

/** The source of a file that is built, whose folder git does not have: `src/db` for `dist/db`. */
function sourceOf({
  file,
  isThere,
}: {
  file: string;
  isThere: IsThere;
}): string | undefined {
  const parts = file.split("/");
  const lacking = parts.findIndex(
    (_, index) => !isThere(parts.slice(0, index + 1).join("/"))
  );
  // Only a whole folder is built, and not one file in a folder that is there.
  if (lacking === -1 || lacking === parts.length - 1) {
    return undefined;
  }
  const rest = parts.slice(lacking + 1);
  const home = parts.slice(0, lacking);
  return [["src"], []]
    .map((folder) => [...home, ...folder, ...rest].join("/"))
    .find(isThere);
}

type Asked = {
  path: string;
  from: string;
  places: Places;
  aliases: Alias[];
};

/** The file or folder an import names, from the repository's root, or nothing for a package's. */
export function importedFile({
  path,
  from,
  aliases,
  places: { isThere, isModule },
}: Asked):
  | { file: string; isFound: boolean; by?: string | undefined }
  | undefined {
  if (isRelative(path)) {
    const file = posix.join(posix.dirname(from), path);
    return { file, isFound: isThere(file) };
  }
  const places = placesOfAlias({ path, aliases });
  const found = places.find(({ start, file }) =>
    // A folder can have the name of a package, and is what is imported only with an index.
    start === "" && !file.endsWith("/")
      ? isModule(file) || isModule(posix.join(file, "index"))
      : isThere(file)
  );
  if (found !== undefined) {
    return { file: found.file, isFound: true, by: found.by };
  }
  // What git does not have can be made by a tool. Any package could be in a folder that needs no alias.
  const named = places.find(({ start }) => start !== "");
  const source = named && sourceOf({ file: named.file, isThere });
  if (source !== undefined) {
    return { file: source, isFound: true };
  }
  return named === undefined ? undefined : { file: named.file, isFound: false };
}

/**
 * The same by the aliases of configs. One over several applications can have the alias of another one,
 * whose own is known to its bundler alone. Such an import is explained by no config: its file is not
 * where the config says and is near the module, or both of them have one.
 */
export function configuredFile({ path, from, places, aliases }: Asked) {
  const found = importedFile({ path, from, places, aliases });
  if (found === undefined || isRelative(path)) {
    return found;
  }
  const near = candidatesOf({ path, from, isThere: places.isThere });
  if (!found.isFound) {
    return near.length > 0 ? undefined : found;
  }
  const home = places.homeOf(from);
  const isOwn = found.by === home || found.by?.startsWith(`${home}/`) === true;
  const isOfAnother =
    NO_PACKAGE.test(path) &&
    home !== "." &&
    !isOwn &&
    !found.file.startsWith(`${home}/`) &&
    near.some((place) => place === home || place.startsWith(`${home}/`));
  return isOfAnother ? undefined : found;
}
