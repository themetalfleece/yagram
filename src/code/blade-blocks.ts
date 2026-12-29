/** Where a block of Blade, the templates of Laravel, ends. */

/** A directive, but not `@@if`, which is printed, nor the `@` of an address. */
const DIRECTIVE = /(?<![\w@])@(\w+)/g;
const CLOSES = /^(?:end\w+|show|stop|append|overwrite)$/i;
/** Another branch, which goes on to where the block of all of them closes. */
const BRANCH = /^(?:else\w*|case|default)$/i;
/** Another branch of a `switch`. One of them ends where the next starts. */
const CASE = /^(?:case|default)$/i;
/** What opens a block that a word of something else closes. */
const OPENS = /^(?:hasSection|section|sectionMissing)$/i;

/** What a directive is given first, with something after it: `('title', 'Orders')`. */
const HAS_VALUE = /^\s*\(\s*(?:'[^']*'|"[^"]*")\s*,/;
const HAS_ARGUMENTS = /^\s*\(/;

/** Something that is done in one tag, such as `@include("a")` or `@csrf`. */
const TAG = /^\s*@\w+\s*(?:\((?:[^()]|\([^()]*\))*\))?\s*$/;

type Kind = "opens" | "closes" | "branch" | "tag";

/** What a directive does to the blocks around it. */
function kindOf({
  word,
  after,
  text,
}: {
  word: string;
  /** What stands behind the word. */
  after: string;
  /** The whole file, which tells by what it closes whether a directive of one's own is a block. */
  text: string;
}): Kind {
  if (CLOSES.test(word)) {
    return "closes";
  }
  const isGiven = HAS_ARGUMENTS.test(after);
  if (BRANCH.test(word) || (/^empty$/i.test(word) && !isGiven)) {
    return "branch";
  }
  const isWhole =
    (/^(?:section|slot)$/i.test(word) && HAS_VALUE.test(after)) ||
    (/^php$/i.test(word) && isGiven);
  const isClosed =
    OPENS.test(word) || new RegExp(`(?<![\\w@])@end${word}\\b`, "i").test(text);
  // `@empty(...)` closes with its own word, and so does every other one that has one.
  return isClosed && !isWhole ? "opens" : "tag";
}

/** What starts on a line with a directive, or nothing when none does or it is over several lines. */
export function bladeBlockAt({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): string | undefined {
  // A comment keeps its lines, and nothing else.
  const text = lines
    .join("\n")
    .replace(/\{\{--[\s\S]*?--\}\}/g, (comment) =>
      comment.replace(/[^\n]/g, " ")
    );
  const written = text.split("\n");
  const first = written[start] ?? "";
  if (!/^\s*@\w/.test(first)) {
    return undefined;
  }
  const part = written.slice(start).join("\n");
  let depth = 0;
  let isFirst = true;
  let isOfCase = false;
  for (const { 0: tag, 1: word = "", index } of part.matchAll(DIRECTIVE)) {
    const after = part.slice(index + tag.length);
    const kind = kindOf({ word, after, text });
    const line = part.slice(0, index).split("\n").length - 1;
    if (isFirst) {
      isFirst = false;
      isOfCase = CASE.test(word);
      if (kind === "tag" || kind === "closes") {
        break;
      }
      depth = 1;
    } else if (kind === "opens") {
      depth += 1;
    } else if (kind === "closes") {
      depth -= 1;
    } else if (isOfCase && depth === 1 && CASE.test(word)) {
      return lines
        .slice(start, start + line)
        .join("\n")
        .trimEnd();
    }
    if (depth === 0) {
      return lines.slice(start, start + line + 1).join("\n");
    }
  }
  // One that is never closed holds no more than itself.
  return TAG.test(first) ? lines[start] : undefined;
}
