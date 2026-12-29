/**
 * The lines of a file of settings that a template engine reads and takes out: those of Helm, Jinja, Salt
 * and ERB. They stand anywhere, whatever they stand in.
 */

/** What opens a tag that has its lines alone, with what closes it. The remarks come first. */
const TAGS = [
  { opens: /^\s*\{\{-?\s*\/\*/, closes: /\*\/\s*-?\}\}/, isRemark: true },
  { opens: /^\s*\{#/, closes: /#\}/, isRemark: true },
  { opens: /^\s*<%#/, closes: /%>/, isRemark: true },
  { opens: /^\s*\{\{/, closes: /\}\}/, isRemark: false },
  { opens: /^\s*\{%/, closes: /%\}/, isRemark: false },
  { opens: /^\s*<%/, closes: /%>/, isRemark: false },
];

const OPENS_BLOCK =
  /^\s*(?:\{[{%]|<%)[-+]?\s*(?:if|unless|with|range|define|block|for|macro|filter|call|raw)\b/;
const CLOSES_BLOCK = /^\s*(?:\{[{%]|<%)[-+]?\s*end/;
const IS_OTHER_BRANCH = /^\s*(?:\{[{%]|<%)[-+]?\s*el/;

/** A key whose name a template writes, or a part of it. */
const IS_KEY = /^\{\{.*\}\}[^{}]*:(?:\s|$)/;

/** What a line is of a template, with the last line of its tag. */
export type TemplateLine = { kind: "action" | "remark"; last: number };

/** The tag that starts on a line and has all its lines alone. */
function tagAt({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): TemplateLine | undefined {
  const line = lines[start] ?? "";
  const tag = TAGS.find(({ opens }) => opens.test(line));
  if (tag === undefined) {
    return undefined;
  }
  const kind = tag.isRemark ? "remark" : "action";
  const after = line.replace(tag.opens, "");
  const length = tag.closes.test(after)
    ? 0
    : lines.slice(start + 1).findIndex((next) => tag.closes.test(next)) + 1;
  const closing = length === 0 ? after : (lines[start + length] ?? "");
  const isWhole =
    tag.closes.test(closing) &&
    closing.slice(closing.search(tag.closes)).replace(tag.closes, "").trim() ===
      "";
  // At the edge there can be words beside it, unless it writes the name of a key: `{{ name }}: one`.
  const isAtEdge = /^\{[{%]/.test(line) && !IS_KEY.test(line);
  if (!isWhole && !isAtEdge) {
    // Several on one line are of the template too: `{% endif %}{% if b %}`.
    return /^\s*(?:(?:\{\{.*?\}\}|\{%.*?%\})\s*)+$/.test(line)
      ? { kind, last: start }
      : undefined;
  }
  return { kind, last: isWhole ? start + length : start };
}

const known = new WeakMap<string[], (TemplateLine | undefined)[]>();

/** What each line is of a template, and nothing for one of the file itself. */
export function templateLines(lines: string[]): (TemplateLine | undefined)[] {
  const read = known.get(lines);
  if (read !== undefined) {
    return read;
  }
  const found: (TemplateLine | undefined)[] = [];
  while (found.length < lines.length) {
    const start = found.length;
    const tag = tagAt({ lines, start });
    const count = tag === undefined ? 1 : tag.last - start + 1;
    found.push(...Array.from({ length: count }, () => tag));
  }
  known.set(lines, found);
  return found;
}

/**
 * How many of the lines right after a key are of it: what writes its value, and the end of each block
 * that opens in it. The one that opens around the next key is not.
 */
export function templateLinesOf({
  lines,
  start,
  end,
  limit,
  hasValue,
}: {
  lines: string[];
  start: number;
  /** The line after the last one of the key without them. */
  end: number;
  /** The line of the next key. */
  limit: number;
  /** Whether the key has its value beside it, so that nothing more writes one. */
  hasValue: boolean;
}): number {
  const tags = templateLines(lines);
  let depth = 0;
  for (const line of lines.slice(start, end)) {
    depth += Number(OPENS_BLOCK.test(line));
    depth = Math.max(0, depth - Number(CLOSES_BLOCK.test(line)));
  }
  let count = 0;
  for (let index = end; index < limit; index += 1) {
    const line = lines[index] ?? "";
    if (OPENS_BLOCK.test(line)) {
      depth += 1;
    } else if (CLOSES_BLOCK.test(line)) {
      if (depth === 0) {
        break;
      }
      depth -= 1;
      count = index - end + 1;
    } else if (
      !hasValue &&
      tags[index]?.kind === "action" &&
      !IS_OTHER_BRANCH.test(line)
    ) {
      count = index - end + 1;
    }
  }
  return count;
}
