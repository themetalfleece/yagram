import { posix } from "node:path";
import { withoutComments } from "../code/comments.ts";
import { folderPath, pathIn } from "./folder-path.ts";
import { type NuxtFolder, nuxtFoldersOf } from "./nuxt.ts";

/** A name as a component is written: `tool-card` is `ToolCard`. */
function componentName(name: string): string {
  return name.replace(/(?:^|[-_.])(\w)/g, (_, letter: string) =>
    letter.toUpperCase()
  );
}

/** The words of a name: `CardHeader` has two, and `UIKit` too. */
function wordsOf(name: string): string[] {
  return name.match(/[A-Z\d]+(?=[A-Z][a-z])|[A-Z]?[a-z\d]+|[A-Z\d]+/g) ?? [];
}

/** Whether a name starts with these words, however they are written. */
function startsWith({ words, start }: { words: string[]; start: string[] }) {
  return start.every(
    (word, index) => word.toLowerCase() === words[index]?.toLowerCase()
  );
}

/** The words of a component's name in Nuxt: its folders and its own, with what both say said once. */
function joinedWords({
  folders,
  words,
}: {
  folders: string[];
  words: string[];
}) {
  const shared = folders.findIndex((_, index) =>
    startsWith({ words, start: folders.slice(index) })
  );
  return [...(shared === -1 ? folders : folders.slice(0, shared)), ...words];
}

/** A path without its ending, in its parts. A folder in brackets only groups what is in it. */
function partsOf(path: string): string[] {
  return path
    .replace(/(?:\.(?:client|server|global|island))*\.\w+$/, "")
    .split("/")
    .filter((part) => !/^\(.*\)$/.test(part));
}

/** What a component is called where Nuxt's config says how, with its file from that folder on. */
function nuxtName({
  inside,
  nuxt: { folder, prefix, isFlat, isBesides },
}: {
  inside: string;
  nuxt: NuxtFolder;
}): string {
  const parts = partsOf(inside);
  const folders = parts.slice(0, -1);
  const last = parts.at(-1) ?? "";
  const before = wordsOf(prefix);
  if (isFlat) {
    const name =
      last === "index" ? (folders.at(-1) ?? posix.basename(folder)) : last;
    const words = wordsOf(name);
    return componentName(
      // A module that adds them, as `shadcn-nuxt`, puts its prefix before each.
      (isBesides
        ? [...before, ...words]
        : joinedWords({ folders: before, words })
      ).join("-")
    );
  }
  return componentName(
    joinedWords({
      folders: [...before, ...folders.flatMap(wordsOf)],
      words: last === "index" ? [] : wordsOf(last),
    }).join("-")
  );
}

/**
 * What a component's file is called in a template where a framework imports it by itself. Nuxt puts
 * its folders before it, and says once what the name repeats of them: `UiCardHeader` for
 * `ui/card/CardHeader.vue`. Others go by the name of the file alone.
 */
function namesOf({
  file,
  folder,
  isNuxt,
  nuxtFolders,
}: {
  file: string;
  folder: string;
  isNuxt: boolean;
  nuxtFolders: NuxtFolder[];
}): string[] {
  const named = nuxtFoldersOf({ file, folders: nuxtFolders });
  if (named.length > 0) {
    return named.map((nuxt) => {
      const inside = pathIn({ folder: nuxt.folder, path: file }) ?? file;
      return nuxtName({ inside, nuxt });
    });
  }
  // The names start under `components`, also where only a folder in it is looked at.
  const [, under] =
    /(?:^|\/)app\/components\/(.+)$/.exec(file) ??
    /(?:^|\/)components\/(.+)$/.exec(file) ??
    [];
  const parts = partsOf(under ?? pathIn({ folder, path: file }) ?? file);
  const last = parts.at(-1) ?? "";
  const words = last === "index" ? [] : wordsOf(last);
  const folders = parts.slice(0, -1).flatMap(wordsOf);
  const names = [
    componentName(joinedWords({ folders, words }).join("-")),
    isNuxt ? "" : componentName(last === "index" ? "" : last),
  ];
  return [...new Set(names)].filter((name) => name !== "");
}

/** Where each component of Vue is, by what a template can call it. One that two have is left out. */
export function componentsIn({
  files,
  folder: named,
  isNuxt,
  nuxtFolders,
}: {
  files: string[];
  folder: string;
  isNuxt: boolean;
  nuxtFolders: NuxtFolder[];
}): Map<string, string> {
  const folder = folderPath(named);
  const found = new Map<string, Set<string>>();
  for (const file of files.filter((each) => each.endsWith(".vue"))) {
    for (const name of namesOf({ file, folder, isNuxt, nuxtFolders })) {
      found.set(name, (found.get(name) ?? new Set()).add(file));
    }
  }
  return new Map(
    [...found].flatMap(([name, [file, ...others]]): [string, string][] =>
      // One for the browser and one for the server stand beside each other.
      file === undefined ||
      others.some((other) => posix.dirname(other) !== posix.dirname(file))
        ? []
        : [[name, file]]
    )
  );
}

/**
 * The file of the component that a tag names. Nuxt loads one later when `Lazy` stands before its
 * name, which can also be the start of a component's own.
 */
export function componentFor({
  tag,
  components,
}: {
  tag: string;
  components: Map<string, string>;
}): string | undefined {
  return (
    components.get(tag) ?? components.get(tag.replace(/^Lazy(?=[A-Z])/, ""))
  );
}

/** The code of a module without its comments, which in a `.vue` file is what its scripts hold. */
function scriptOf({ file, text }: { file: string; text: string }): string {
  const code = file.endsWith(".vue")
    ? [
        ...text
          .replace(/<!--[\s\S]*?-->/g, "")
          .matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g),
      ]
        .map(([, script = ""]) => script)
        .join("\n")
    : text;
  return withoutComments({ text: code, hasHashComments: false });
}

/** The components a `.vue` file uses in its template and does not import, by their names. */
export function tagsIn({
  file,
  text,
}: {
  file: string;
  text: string;
}): string[] {
  if (posix.extname(file) !== ".vue") {
    return [];
  }
  const script = scriptOf({ file, text });
  const markup = text.replace(
    /<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g,
    ""
  );
  const tags = [
    ...markup.matchAll(/<([A-Z]\w*|[a-z]\w*(?:-\w+)+)(?=[\s/>])/g),
  ].map(([, tag = ""]) => componentName(tag));
  return [...new Set(tags)].filter(
    (tag) => !new RegExp(`\\bimport\\b[^;"']*\\b${tag}\\b`).test(script)
  );
}

/** Where Nuxt has every component, for a module that imports one by its name. */
export const NUXT_COMPONENTS = "#components";

/** The components that a file imports from there, or asks for by their names. */
export function namedComponentsIn(module: {
  file: string;
  text: string;
}): string[] {
  const text = scriptOf(module);
  const asked = [
    ...text.matchAll(/\bresolveComponent\(\s*(["'])([\w-]+)\1/g),
  ].map(([, , name = ""]) => componentName(name));
  const imported = [
    ...text.matchAll(
      /\bimport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']#components["']/g
    ),
  ]
    .flatMap(([, names = ""]) => names.split(","))
    .map((name) => name.trim().replace(/^type\s+|\s+as\s[\s\S]*$/g, ""))
    .filter((name) => name !== "");
  return [...imported, ...asked];
}
