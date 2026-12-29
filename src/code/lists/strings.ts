import type { SyntaxNode } from "./syntax.ts";

/** What the grammars call a string, a symbol of Ruby and a word of `%w[]`. */
const STRINGS =
  /^(?:(?:\w+_)?string(?:_literal)?|bare_symbol|delimited_symbol|simple_symbol)$/;

/** What a string is made of when nothing is put into it. */
const CONTENT =
  /^(?:\w+_)?(?:string|literal)_(?:content|delimiter|end|fragment|start)$|^raw_string_\w+$/;

/** A string of bytes, or one that Python puts together. */
const SPECIAL = /^(?:b|br|f|fr|rb|rf)["'#]/i;

/** Whether a node is a string of any kind, also one that is put together. */
export function isString({ type }: SyntaxNode): boolean {
  return STRINGS.test(type);
}

/** What a node says that is one string and nothing else, with nothing put into it. */
export function stringOf(node: SyntaxNode): string | undefined {
  if (
    !isString(node) ||
    SPECIAL.test(node.text) ||
    node.children.some(({ type }) => !CONTENT.test(type))
  ) {
    return undefined;
  }
  const contents = node.children.filter(({ type }) =>
    /_(?:content|fragment)$/.test(type)
  );
  // A symbol, and a string of C# such as `@"a"`, have no parts.
  const said =
    node.children.length === 0
      ? /^(?::([^"]+)|@"([^"]+)")$/.exec(node.text)?.slice(1).join("")
      : contents.map(({ text }) => text).join("");
  return said === undefined || said === "" || /[\\\n]/.test(said)
    ? undefined
    : said;
}
