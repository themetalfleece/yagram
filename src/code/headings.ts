/** Where the sections of a document start, in Markdown, AsciiDoc, reStructuredText and a plugin's readme. */

const HEADING = /^(#{1,6})\s/;

/** An item of a list. */
export const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/;
/** The line under a heading that has no `#`: `=====` for the first level and `-----` for the second. */
const UNDERLINE = /^ {0,3}(?:(=+)|-+)\s*$/;
/** What starts no paragraph: a quote, a row of a table, a rule, and the mark of code. */
const NO_PARAGRAPH = /^\s*(?:[>|]|[-=*_]{3,}\s*$|`{3}|~{3}|$)/;

/** The level of the heading that starts on each line of Markdown, and nothing for the others. */
export function headingsOf(lines: string[]): (number | undefined)[] {
  // The settings at the top end with a line that looks like the one under a heading.
  const settings = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  return lines.map((line, index) => {
    const level = HEADING.exec(line)?.[1]?.length;
    const before = lines[index - 1] ?? "";
    const isAlone =
      index > settings &&
      /^ {0,3}\S/.test(line) &&
      !LIST_ITEM.test(line) &&
      !NO_PARAGRAPH.test(line) &&
      (before.trim() === "" || HEADING.test(before) || index === settings + 1);
    const under = UNDERLINE.exec(lines[index + 1] ?? "");
    if (level !== undefined || !isAlone || under === null) {
      return level;
    }
    return under[1] === undefined ? 2 : 1;
  });
}

/** Around what is shown as it is in AsciiDoc, and around a comment. */
const ASCIIDOC_FENCE = /^(?:-{4,}|\.{4,}|\/{4,}|`{3,})$/;

/** The level of the heading that starts on each line of AsciiDoc: `== Refunds`. */
export function asciidocHeadings(lines: string[]): (number | undefined)[] {
  let fence: string | undefined;
  return lines.map((line) => {
    const mark = line.trimEnd();
    if (ASCIIDOC_FENCE.test(mark) && (fence === undefined || fence === mark)) {
      fence = fence === undefined ? mark : undefined;
    }
    return fence === undefined
      ? /^(={1,6})\s+\S/.exec(line)?.[1]?.length
      : undefined;
  });
}

/** The level of the heading on each line of a WordPress plugin's readme: `== Description ==`. */
export function wordpressHeadings(lines: string[]): (number | undefined)[] {
  return lines.map((line) => {
    const signs = /^\s*(={1,3})\s*[^=\s].*?\s*\1\s*$/.exec(line)?.[1];
    return signs === undefined ? undefined : 4 - signs.length;
  });
}

/** A line of one sign, under a title of reStructuredText and at times over it. */
const RULE = /^([!-/:-@[-`{-~])\1+\s*$/;

/**
 * The level of the title that stands on each line of reStructuredText. Each document has its own
 * signs for them: the first it uses is the highest.
 */
export function restHeadings(lines: string[]): (number | undefined)[] {
  const signs: string[] = [];
  return lines.map((line, index) => {
    const [under = "", sign] = RULE.exec(lines[index + 1] ?? "") ?? [];
    const above = RULE.exec(lines[index - 1] ?? "")?.[1];
    const isTitle =
      sign !== undefined &&
      line.trim() !== "" &&
      !RULE.test(line) &&
      under.trimEnd().length >= line.trimEnd().length &&
      ((lines[index - 1] ?? "").trim() === "" || above === sign);
    if (!isTitle) {
      return undefined;
    }
    const style = above === undefined ? sign : `${sign} twice`;
    if (!signs.includes(style)) {
      signs.push(style);
    }
    return signs.indexOf(style) + 1;
  });
}
