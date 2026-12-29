/** The syntax trees of files, by the grammars of `@vscode/tree-sitter-wasm`. */
import { createRequire } from "node:module";
import type treeSitter from "@vscode/tree-sitter-wasm";
import { filledFile } from "../filled-file.ts";
import { C_SHARP } from "./c-sharp.ts";
import { isComponent } from "./components.ts";
import { CPP } from "./cpp.ts";
import type { Dialect } from "./dialect.types.ts";
import { GO } from "./go.ts";
import { JAVA } from "./java.ts";
import { JAVASCRIPT } from "./javascript.ts";
import { PHP } from "./php.ts";
import { PYTHON } from "./python.ts";
import { RUBY } from "./ruby.ts";
import { RUST } from "./rust.ts";
import { type SyntaxNode, syntaxOf } from "./syntax.ts";

type Grammar = {
  name: string;
  files: RegExp;
  /** How it spells lists. A shell has none that a map is held to. */
  dialect: Dialect | undefined;
};

/** The grammars by the files they read. */
const GRAMMARS: Grammar[] = [
  {
    name: "typescript",
    files: /\.[cm]?ts$/i,
    dialect: JAVASCRIPT,
  },
  { name: "tsx", files: /\.tsx$/i, dialect: JAVASCRIPT },
  { name: "javascript", files: /\.[cm]?jsx?$/i, dialect: JAVASCRIPT },
  { name: "python", files: /\.pyi?$/i, dialect: PYTHON },
  { name: "go", files: /\.go$/i, dialect: GO },
  { name: "rust", files: /\.rs$/i, dialect: RUST },
  { name: "java", files: /\.java$/i, dialect: JAVA },
  { name: "c-sharp", files: /\.csx?$/i, dialect: C_SHARP },
  {
    name: "cpp",
    files: /\.(?:c|cc|cpp|cxx|h|hh|hpp|hxx|ino)$/i,
    dialect: CPP,
  },
  { name: "php", files: /\.(?:php|phtml)$/i, dialect: PHP },
  { name: "ruby", files: /\.(?:rb|rake)$/i, dialect: RUBY },
  {
    name: "bash",
    files: /\.(?:sh|bash|zsh|ksh|bats)$|(?:^|\/)(?!\w*file$)[^./]+$/i,
    dialect: undefined,
  },
];

/** What a script inside YAML is read as. */
export const SHELL_FILE = "run.sh";
/** A file whose name has no ending is a script when its first line says so. */
const HAS_NO_ENDING = /(?:^|\/)[^./]+$/;
const CALLS_SHELL = /^#!.*\b(?:ba|z|k|da)?sh\b/;

/** What the script of a component is read as, and what its markup is. */
export const SCRIPT_FILE = "script.ts";
export const MARKUP_FILE = "markup.tsx";

/** The parsers that are ready, by the names of their grammars. */
const parsers = new Map<string, treeSitter.Parser>();

function grammarOf(file: string): Grammar | undefined {
  return GRAMMARS.find(({ files }) => files.test(file));
}

/** The runtime, which must be started a single time: a second start takes the first one's memory. */
let runtime: Promise<typeof treeSitter> | undefined;

async function startRuntime(): Promise<typeof treeSitter> {
  const { default: started } = await import("@vscode/tree-sitter-wasm");
  await started.Parser.init();
  return started;
}

async function load(name: string): Promise<void> {
  if (parsers.has(name)) {
    return;
  }
  runtime ??= startRuntime();
  const { Language, Parser } = await runtime;
  const file = createRequire(import.meta.url).resolve(
    `@vscode/tree-sitter-wasm/wasm/tree-sitter-${name}.wasm`
  );
  parsers.set(name, new Parser().setLanguage(await Language.load(file)));
}

/** What is being loaded. The grammars share the runtime's memory, so they come one after another. */
let loading: Promise<void> = Promise.resolve();

/**
 * Loads what the lists of these files are read with. Loading takes a moment and a map is described
 * at once, so this comes before it, for the files whose lists are asked for and no others.
 */
export async function loadGrammars(files: string[]): Promise<void> {
  async function loadAll(): Promise<void> {
    // A component's script is TypeScript, or can be, and its markup has tags among the code.
    const read = files.flatMap((file) => {
      if (isComponent(file)) {
        return [SCRIPT_FILE, MARKUP_FILE];
      }
      return /\.ya?ml$/i.test(filledFile({ file: file }))
        ? [SHELL_FILE]
        : [file];
    });
    for (const file of read) {
      const name = grammarOf(file)?.name;
      if (name !== undefined) {
        await load(name);
      }
    }
  }
  // One that failed is for whoever asked for it, and does not stop the next.
  loading = loading.then(loadAll, loadAll);
  await loading;
}

/** How a file's language spells lists, or nothing for one that no grammar here reads. */
export function dialectOf(file: string): Dialect | undefined {
  return grammarOf(file)?.dialect;
}

const HAS_TYPES = /\.(?:ts|tsx|mts|cts)$/;
/** More than the type of a template takes. */
const LONGEST_TYPE = 2000;

/**
 * A script with spaces for the type of each template, as in ``sql<User[]>`…` ``. The grammar takes
 * many of those for a comparison, and then nothing around one can be read.
 */
function withoutTemplateTypes(text: string): string {
  let written = text;
  for (const { index } of text.matchAll(/(?<!=)>(?=`)/g)) {
    let depth = 0;
    for (let at = index; at > Math.max(0, index - LONGEST_TYPE); at -= 1) {
      const sign = text[at];
      if (sign === "`") {
        break;
      }
      if (sign === ">" && text[at - 1] !== "=") {
        depth += 1;
      }
      if (sign === "<") {
        depth -= 1;
      }
      if (depth === 0) {
        if (/[\w$]/.test(text[at - 1] ?? "")) {
          const type = text.slice(at, index + 1).replace(/[^\r\n]/g, " ");
          written = written.slice(0, at) + type + written.slice(index + 1);
        }
        break;
      }
    }
  }
  return written;
}

/**
 * The parser's own tree of a text, which whoever asks must `delete`, or nothing for a file that no
 * grammar here reads or whose grammar is not loaded.
 */
export function treeOf({
  file,
  text,
}: {
  file: string;
  text: string;
}): treeSitter.Tree | undefined {
  if (HAS_NO_ENDING.test(file) && !CALLS_SHELL.test(text)) {
    return undefined;
  }
  const parser = parsers.get(grammarOf(file)?.name ?? "");
  const read = HAS_TYPES.test(file) ? withoutTemplateTypes(text) : text;
  return parser?.parse(read) ?? undefined;
}

/** The syntax tree of a text, read as the file is. */
export function parse({
  file,
  text,
}: {
  file: string;
  text: string;
}): SyntaxNode {
  const tree = treeOf({ file, text });
  if (tree === undefined) {
    throw new Error(
      `${file} cannot be parsed: its grammar must be loaded with loadGrammars first.`
    );
  }
  const root = syntaxOf({ tree, text });
  tree.delete();
  return root;
}
