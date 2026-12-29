import { posix } from "node:path";
import { STRING, withoutComments } from "../code/comments.ts";
import { folderPath, pathIn } from "./folder-path.ts";
import type { Repository } from "./source.types.ts";

/** How Nuxt has the components of a folder called. */
export type NuxtFolder = {
  /** From the repository's root. */
  folder: string;
  /** What stands before each name, which can be nothing. */
  prefix: string;
  /** Whether the folders in it say nothing: in `shadcn-nuxt`, or with `pathPrefix: false`. */
  isFlat: boolean;
  /** Whether the components go by these names besides those that the folder over it gives them. */
  isBesides: boolean;
};

/** What a config says of a folder, before it is known where that is. */
type Entry = Omit<NuxtFolder, "folder"> & { path: string };

const FLAT = /\bpathPrefix\s*:\s*false\b/;

/** Where Nuxt looks when a config names no folder: in the first two it starts the names anew. */
const COMPONENTS = "~/components";
const OWN_FOLDERS = [`${COMPONENTS}/global`, `${COMPONENTS}/islands`];

/** Each innermost object. */
const INNERMOST = /\{([^{}]*)\}/;

function isNuxtConfig(file: string): boolean {
  return /^nuxt\.config\.[cm]?[jt]s$/.test(posix.basename(file));
}

/** A config without its comments, and without the brackets in its texts, as in `*.{ts,vue}`. */
function codeOf(text: string): string {
  return withoutComments({ text, hasHashComments: false }).replace(
    new RegExp(STRING.source, "g"),
    (string) => string.replace(/[{}[\]]/g, " ")
  );
}

/** The lists and objects that a config sets under a name. */
function valuesOf({ code, name }: { code: string; name: string }): string[] {
  const starts = code.matchAll(
    new RegExp(`(?<![\\w$.])${name}["']?\\s*:\\s*(?=[[{])`, "g")
  );
  return [...starts].map(({ index, 0: lead }) => {
    const rest = code.slice(index + lead.length);
    let depth = 0;
    const end = [...rest].findIndex((letter) => {
      if (/[[{]/.test(letter)) {
        depth += 1;
      }
      if (/[\]}]/.test(letter)) {
        depth -= 1;
      }
      return depth === 0;
    });
    return rest.slice(0, end + 1);
  });
}

/** The text that a setting has in an object. */
function textOf({
  object,
  name,
}: {
  object: string;
  name: string;
}): string | undefined {
  return new RegExp(`(?<![\\w$])${name}\\s*:\\s*(["'\`])([^"'\`]*)\\1`).exec(
    object
  )?.[2];
}

/** The folders that a value of `components` names, by objects and by their paths alone. */
function entriesIn(value: string): Entry[] {
  const entries: Entry[] = [];
  let rest = value;
  for (;;) {
    const found = INNERMOST.exec(rest);
    if (found === null) {
      break;
    }
    const [object, inside = ""] = found;
    const isFlat = FLAT.test(inside);
    const path =
      textOf({ object: inside, name: "path" }) ??
      // Put together, as `resolve("./ui")` or `join(here, "ui")`.
      /(?<![\w$])path\s*:\s*[\w$.\s(,]*?(["'`])([^"'`]+)\1/.exec(inside)?.[2] ??
      (isFlat ? COMPONENTS : undefined);
    if (path !== undefined) {
      const prefix = textOf({ object: inside, name: "prefix" }) ?? "";
      entries.push({ path, prefix, isFlat, isBesides: false });
    }
    // What holds the list, as `{ dirs: ["~/ui"] }`, names no folder of its own.
    rest = rest.replace(object, () => (path === undefined ? inside : ""));
  }
  const listed = [...rest.matchAll(/(["'`])([~@.]+\/[^"'`]*)\1/g)];
  return [
    ...entries,
    ...listed.map(([, , path = ""]) => ({
      path,
      prefix: "",
      isFlat: false,
      isBesides: false,
    })),
  ];
}

/** What Nuxt's configs say of how the components of each folder are called. */
export function nuxtFoldersIn({ files, read }: Repository): NuxtFolder[] {
  return files.filter(isNuxtConfig).flatMap((file) => {
    const code = codeOf(read(file));
    const home = posix.dirname(file);
    const source = textOf({ object: code, name: "srcDir" });
    const homes = [
      ...new Set(
        ["", "app", "src", source ?? ""].map((part) => posix.join(home, part))
      ),
    ];
    const named = valuesOf({ code, name: "components" }).flatMap(entriesIn);
    const own = [COMPONENTS, ...(named.length === 0 ? OWN_FOLDERS : [])];
    const entries: Entry[] = [
      ...named,
      ...valuesOf({ code, name: "shadcn" }).map((object) => ({
        path: textOf({ object, name: "componentDir" }) ?? "~/components/ui",
        prefix: textOf({ object, name: "prefix" }) ?? "",
        isFlat: true,
        isBesides: true,
      })),
      ...own.map((path) => ({
        path,
        prefix: "",
        isFlat: false,
        isBesides: false,
      })),
    ];
    return entries.flatMap(({ path, ...entry }) =>
      homes.map((each) => ({
        ...entry,
        folder: folderPath(
          posix.join(each, path.replace(/^(?:~~?|@@?)(?=\/)/, "."))
        ),
      }))
    );
  });
}

/** Whether Nuxt names the components of a folder. An application without it can stand beside one. */
export function isOfNuxt({
  folder,
  uses,
  files,
}: {
  folder: string;
  /** Whether the repository uses Nuxt. */
  uses: boolean;
  files: string[];
}): boolean {
  const configs = files.filter(isNuxtConfig);
  return configs.length === 0
    ? uses
    : configs.some((file) => {
        const home = folderPath(posix.dirname(file));
        return (
          pathIn({ folder: home, path: folder }) !== undefined ||
          pathIn({ folder, path: file }) !== undefined
        );
      });
}

/**
 * What Nuxt says of a file: of the folders that hold it, the innermost, since it looks there first
 * and takes each file once, and then those that give it one more name.
 */
export function nuxtFoldersOf({
  file,
  folders,
}: {
  file: string;
  folders: NuxtFolder[];
}): NuxtFolder[] {
  const over = folders.filter(
    ({ folder }) => pathIn({ folder, path: file }) !== undefined
  );
  const [first] = over
    .filter(({ isBesides }) => !isBesides)
    // A config's own entry stands before the folder that Nuxt takes without one.
    .toSorted((one, two) => two.folder.length - one.folder.length);
  return first === undefined
    ? []
    : [first, ...over.filter(({ isBesides }) => isBesides)];
}
