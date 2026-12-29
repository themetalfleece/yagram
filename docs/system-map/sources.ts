/** Finds what is particular to this package: its commands, its sources and its page's parts. */
import type { Source } from "yagram";
import { codeFolders } from "yagram/sources/folders";

const CLI = "src/cli/cli.ts";
/** Where the functions are that a command calls. */
const COMMAND_FILES = [
  CLI,
  "src/cli/write-index.ts",
  "src/vite/page-server.ts",
];

/** What `yagram` can be told to do, each with its branch of the command line and what that calls. */
export const COMMANDS: Source = {
  find: ({ read }) => {
    const functions = new Map(
      COMMAND_FILES.flatMap((file) => [
        ...read(file).matchAll(
          /^(?:export )?(?:async )?function (\w+)\([\s\S]*?^\}$/gm
        ),
      ]).map(([text, name]) => [name, text])
    );
    return [
      ...read(CLI).matchAll(
        /^ {2}if \(command === "([^"]+)"\) \{\n([\s\S]*?)^ {2}\}$/gm
      ),
    ].map(([branch, name = "", body = ""]) => {
      const called = [...body.matchAll(/(\w+)\(/g)].flatMap(
        ([, each]) => functions.get(each) ?? []
      );
      if (called.length === 0) {
        throw new Error(`${CLI}: the command ${name} calls no known function.`);
      }
      return { name, text: [branch, ...called].join("\n") };
    });
  },
};

/** The functions of `src/sources` that a config can call. */
export const SOURCES: Source = {
  find: ({ files, read }) =>
    files
      .filter((file) => /^src\/sources\/[a-z]+\.ts$/.test(file))
      .flatMap((file) =>
        [
          ...read(file).matchAll(
            /^export function (\w+)\((?:(?!^export)[\s\S])*?\): (?:Workspace)?Source \{$[\s\S]*?^\}$/gm
          ),
        ].flatMap(([text, name]) =>
          name === undefined ? [] : [{ name, text }]
        )
      ),
};

/** What people call the languages whose name is more than the grammar's with a capital. */
const LANGUAGE_NAMES = new Map([
  ["typescript", "TypeScript"],
  ["tsx", "TypeScript with JSX"],
  ["javascript", "JavaScript"],
  ["c-sharp", "C#"],
  ["cpp", "C and C++"],
  ["php", "PHP"],
  ["bash", "Shell scripts"],
]);

/** The languages whose grammar comes with the package, by the grammar's name. */
export const LANGUAGES: Source = {
  find: ({ read }) =>
    [
      ...read("src/code/lists/grammars.ts").matchAll(/\bname: "([\w-]+)"/g),
    ].flatMap(([, name = ""]) => [
      {
        name,
        label:
          LANGUAGE_NAMES.get(name) ??
          `${name.charAt(0).toUpperCase()}${name.slice(1)}`,
      },
    ]),
};

const modules = codeFolders({ folder: "src" });

/** The folders of `src`, with imports through the aliases of `package.json` read as paths. */
export const FOLDERS: Source = {
  find: ({ read, ...repository }) =>
    modules
      .find({
        ...repository,
        read: (file) => read(file).replaceAll(/"#(config|page)\//g, '"@/$1/'),
      })
      .filter(({ name }) => name !== "testing"),
};

const PARTS = "src/page/components";
const parts = codeFolders({ folder: PARTS });

/** The page's components, each described by the comment over it in the code. */
export const COMPONENTS: Source = {
  find: (repository) =>
    parts.find(repository).map((part) => {
      const file = `${PARTS}/${part.name}/${part.name}.component.tsx`;
      const text = repository.files.includes(file) ? repository.read(file) : "";
      const description = /\/\*\* ([^*]+) \*\/\nexport function /.exec(
        text
      )?.[1];
      return { ...part, description };
    }),
};
