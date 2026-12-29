const QUOTES = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/.source;

/** How deep templates and brackets within a template are followed. A pattern can't do without end. */
const DEPTH = 4;

/** What stands in the `${}` of a template: code, with strings, brackets and templates of its own. */
function placeholder(depth: number): string {
  const nested =
    depth === 0
      ? ""
      : `|\\{${placeholder(depth - 1)}\\}|${template(depth - 1)}`;
  return `(?:[^\`{}"']|${QUOTES}${nested})*`;
}

/** A template of JavaScript. A backtick in its `${}` opens another one, and does not end it. */
function template(depth: number): string {
  return `\`(?:[^\`\\\\$]|\\\\[^]|\\$(?!\\{)|\\$\\{${placeholder(depth)}\\})*\``;
}

/**
 * A string of most languages, as the source of a pattern. What stands between backticks and is no
 * template of JavaScript, such as a raw string of Go, ends at the next backtick.
 */
export const STRING = new RegExp(
  `${QUOTES}|${template(DEPTH)}|\`(?:[^\`\\\\]|\\\\[^])*\``
);

/**
 * A regular expression of JavaScript, where a value can stand, since a `/` elsewhere divides. One
 * such as `/\/*$/` would otherwise open a comment and take the code after it away.
 */
export const EXPRESSION =
  /(?<=(?:^|[(,=:[!&|?{};\n]|=>|\breturn)\s*)\/(?![/*])(?:[^/\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\//;

/** Code without its comments and doc strings. A string that looks like one keeps its text. */
export function withoutComments({
  text,
  hasHashComments,
}: {
  text: string;
  /** Whether a `#` starts a comment, as in Python. In JavaScript it starts a private name. */
  hasHashComments: boolean;
}): string {
  // Not a private method of JavaScript: `#refresh() {`.
  const hash = hasHashComments
    ? "|(?<=^|\\s)#(?!\\[|\\w+\\([^\\n]*\\{[ \\t]*(?:\\n|$))[^\\n]*"
    : "";
  // The words of a list in Elixir, which can be colours: `~w(#fff #000)`.
  const words = hasHashComments
    ? "|~[wW](?:\\([^)]*\\)|\\[[^\\]]*\\]|\\{[^}]*\\})"
    : "";
  return text
    .replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, "")
    .replace(
      new RegExp(
        `(${STRING.source}|${EXPRESSION.source}${words})|/\\*[\\s\\S]*?\\*/|//[^\\n]*${hash}`,
        "g"
      ),
      (_, kept: string | undefined) => kept ?? ""
    );
}
