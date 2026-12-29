/** Splits a component's file, such as a `.vue`, into its script and what else can run. */
import { bracketAt } from "../brackets.ts";

export type Component = {
  script: string;
  /** Whether the script has tags in it, which plain TypeScript does not know. */
  hasTags: boolean;
  /** What its markup runs: `{states.push("a")}`, `@click="states.push('a')"`. */
  expressions: string[];
  /** The names its fields write to: `v-model="states"`, `bind:group={states}`. */
  written: string[];
};

/** Whether a file is of components that hold a script among markup. */
export function isComponent(file: string): boolean {
  return /\.(?:vue|svelte|astro)$/i.test(file);
}

const SCRIPT =
  /<script\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/script\s*>/gi;

/** What stands in the braces of a markup. */
function inBraces(markup: string): string[] {
  const found: string[] = [];
  for (let index = markup.indexOf("{"); index !== -1; ) {
    const bracket = bracketAt(markup.slice(index));
    if (bracket !== undefined) {
      // Two braces of Vue, and the word a block of Svelte starts with: `{#each states as state}`.
      found.push(
        bracket.inside
          .replace(/^\{([\s\S]*)\}$/, "$1")
          .replace(/^\s*[#:@/](?:else\s+)?\w+/, "")
      );
    }
    index = markup.indexOf(
      "{",
      index + 1 + (bracket === undefined ? 0 : bracket.inside.length)
    );
  }
  return found;
}

/** The script of a component, and what its markup does. */
export function splitComponent({
  file,
  text,
}: {
  file: string;
  text: string;
}): Component {
  const [, front = ""] = file.endsWith(".astro")
    ? (/^\s*---\r?\n([\s\S]*?)\n---/.exec(text) ?? [])
    : [];
  const rest = text
    .slice(front === "" ? 0 : text.indexOf(front) + front.length + 4)
    .replace(/<!--[\s\S]*?-->/g, "");
  const scripts = [...rest.matchAll(SCRIPT)];
  const markup = rest
    .replace(SCRIPT, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "");
  const attributes = [
    ...markup.matchAll(
      /([\w:@.#-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g
    ),
  ].map(([, name = "", double, single, braces]) => ({
    name,
    value: double ?? single ?? braces ?? "",
  }));
  return {
    script: [front, ...scripts.map(([, , script = ""]) => script)].join("\n"),
    hasTags: scripts.some(([, said = ""]) =>
      /\blang\s*=\s*["']?[jt]sx\b/.test(said)
    ),
    expressions: [
      ...inBraces(markup),
      ...attributes
        .filter(({ name }) => /^(?:v-|[@:#])/.test(name))
        // `state of states` is no expression, and `state in states` is one.
        .map(({ value }) => value.replace(/\s+of\s+/, " in ")),
    ],
    written: [
      ...attributes
        .filter(({ name }) => /^(?:v-model|bind:)/.test(name))
        .map(({ value }) => value),
      // `bind:states` alone writes to what has its name.
      ...[...markup.matchAll(/\sbind:(\w+)(?=[\s/>])(?!\s*=)/g)].map(
        ([, name = ""]) => name
      ),
    ],
  };
}
