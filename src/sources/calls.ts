import { bracketAt } from "../code/brackets.ts";
import { isCodeFile, isUnderTests } from "../code/code-files.ts";
import { EXPRESSION, STRING, withoutComments } from "../code/comments.ts";
import type { Source } from "./source.types.ts";

/** What is no code. A regular expression can hold a quote, which would open a string of its own. */
const QUOTED = new RegExp(`${STRING.source}|${EXPRESSION.source}`, "g");

/** Type arguments, up to three deep. */
const TYPES = "<(?:[^<>]|=>|<(?:[^<>]|=>|<(?:[^<>]|=>)*>)*>)*>";

/** Where a call stands in a file, with what it is assigned to. */
type Span = { start: number; end: number };

function spanOf({ code, match }: { code: string; match: RegExpExecArray }) {
  const { 0: opening, index } = match;
  const bracket = index + Math.max(opening.search(/\((?=\s*(?:\{|$))/), 0);
  const after = bracketAt(code.slice(bracket))?.after;
  const end =
    after === undefined ? index + opening.length : code.length - after.length;
  const line = code.lastIndexOf("\n", index - 1) + 1;
  // Such as `export const SEND = await`.
  const isAlone = /^[^(){};]*$/.test(code.slice(line, index));
  return {
    start: isAlone ? line : index,
    end: end + (/^[ \t]*[;,)]*\s*/.exec(code.slice(end))?.[0].length ?? 0),
  };
}

/** A file's code without its other calls and what it imports, so that a change of one is of no other. */
function codeOf({
  code,
  own,
  all,
}: {
  code: string;
  own: Span;
  all: Span[];
}): string {
  const others = all.filter(
    ({ start, end }) => end <= own.start || start >= own.end
  );
  let from = 0;
  let kept = "";
  for (const { start, end } of others) {
    kept += code.slice(from, Math.max(start, from));
    from = Math.max(end, from);
  }
  return (kept + code.slice(from))
    .replace(/^import\b[^;"']*["'][^"'\n]+["'];?\s*/gm, "")
    .trim();
}

/** Whether a file is a module that is no test, and in no folder of tests. */
function isOwnCode(file: string): boolean {
  return isCodeFile(file) && !isUnderTests(`/${file}`);
}

/**
 * Things defined by calling a function with an object that opens with a literal name, such as
 * `export const SEND = defineJob({ name: "send", ... })`: jobs, events, queues, commands.
 * `callee` is the function and `key` the property that names the thing. Comments do not count, nor
 * does a string that speaks of the function.
 */
export function namedCalls({
  callee,
  key = "name",
  isCode = isOwnCode,
}: {
  callee: string;
  key?: string | undefined;
  /** Which files to look in: every module but tests and stories, unless given. */
  isCode?: ((file: string) => boolean) | undefined;
}): Source {
  // A chain can be broken before its dot.
  const name = callee.split(".").map(RegExp.escape).join("\\s*[?!]?\\.\\s*");
  const opening = `\\s*\\{\\s*["']?${RegExp.escape(key)}["']?\\s*:\\s*`;
  // A method of that name is no call: it starts a statement, and its brackets lead to a body, or in an interface to its type.
  const method = `(?<=(?:^|[{};,\\n])\\s*(?:(?:async|override|private|protected|public|static)\\s+)*)${name}(?:${TYPES})?\\((?!${opening}["'\`])[^()]*\\)\\s*(?:(?::[^;{}()]*)?\\{|:[^;{}()]*;)`;
  // The name is taken only where the object opens with it, and a match ends there, so it never
  // runs into the next call. A call without one still matches, and `find` refuses it.
  const calls = new RegExp(
    `(?<!function )(?<![\\w$])(?!${method})${name}(?:(?:${TYPES})?\\((?:${opening}(?:"([^"\\n\\\\]+)"|'([^'\\n\\\\]+)'|\`([^\`$\\\\]+)\`)(?!\\s*[+.]))?|<)`,
    "g"
  );
  // With its types too: `defineJob<Data>(`.
  const opens = new RegExp(`${name}[(<]`);
  const inTemplate = new RegExp(`\\$\\{[^}]*${name}[(<]`);

  /** Whether a string speaks of the function. In a template it can also be called. */
  function isMention(string: string): boolean {
    return opens.test(string) && !inTemplate.test(string);
  }

  return {
    find({ files, read }) {
      return files.filter(isCode).flatMap((file) => {
        const text = read(file);
        const code = withoutComments({
          text,
          hasHashComments: !isCodeFile(file),
        }).replace(QUOTED, (string) => (isMention(string) ? '""' : string));
        const renamed = new RegExp(
          `^import\\b[^;"']*[{,]\\s*${name}\\s+as\\s+([\\w$]+)`,
          "m"
        ).exec(code)?.[1];
        if (renamed !== undefined) {
          throw new Error(
            `${file} imports ${callee} as ${renamed}, so its calls cannot be found. Import it by its own name.`
          );
        }
        const matches = [...code.matchAll(calls)];
        const all = matches.map((match) => spanOf({ code, match }));
        return matches.map(
          ({ index, 1: double, 2: single, 3: plain }, position) => {
            const found = [double, single, plain].find(
              (each) => each !== undefined
            );
            if (found === undefined) {
              const [line = ""] = code.slice(index).split("\n");
              throw new Error(
                `${file}: a call of ${callee} does not open with a literal ${key}. When another property names it, give that as \`key\`: ${line.trim()}`
              );
            }
            const own = all[position] ?? { start: 0, end: 0 };
            return { name: found, text: codeOf({ code, own, all }) };
          }
        );
      });
    },
  };
}
