/**
 * Decorators, attributes and directives: `@app.task`, `#[serde(default)]`, `[Required]`,
 * `//go:embed`, `//encore:api public`, `// +kubebuilder:validation:Maximum=365`.
 */
import { bracketAt } from "./brackets.ts";

/**
 * A comment of Go that tells a tool something of what is under it, as the source of a pattern. What
 * a linter is to leave alone says nothing of what the code does.
 */
export const DIRECTIVE =
  /\/\/(?:(?!(?:lint|nolint):)[a-z0-9]+:[a-z0-9]|[ \t]?\+[a-z][\w-]*(?:[:=]\S.*)?[ \t]*(?=\r?\n|$))/i;

/** The text after the decorator that a text starts with, or nothing when it starts with none. */
export function afterDecorator(text: string): string | undefined {
  const directive = new RegExp(`^(?=${DIRECTIVE.source}).*`, "i").exec(
    text
  )?.[0];
  if (directive !== undefined) {
    return text.slice(directive.length);
  }
  const mark = /^(?:@[\w.:]*(?:<[^>\n]*>(?=\())?|#!?(?=\[)|(?=\[[A-Z]))/.exec(
    text
  )?.[0];
  if (mark === undefined) {
    return undefined;
  }
  let rest = text.slice(mark.length);
  for (;;) {
    // What it is called with, and what is asked of the result: `@app.on("start").first`.
    const more = /^[ \t]*(?=\()|^(?=\[)|^\.[\w.]+/.exec(rest)?.[0];
    if (more === undefined) {
      return rest;
    }
    rest = rest.slice(more.length);
    if (/^[([]/.test(rest)) {
      const bracket = bracketAt(rest);
      if (bracket === undefined) {
        return undefined;
      }
      rest = bracket.after;
    }
  }
}

/** A comment that only says something to who reads it. */
const NO_DIRECTIVE = new RegExp(
  `^(?:(?!${DIRECTIVE.source})//.*|#(?!!?\\[).*|/\\*[^]*?\\*/)`,
  "i"
);

/** The decorators in lines that hold nothing else but comments, or nothing when they hold more. */
export function decoratorsIn(text: string): string | undefined {
  const found: string[] = [];
  let rest = text.trimStart();
  while (rest !== "") {
    const comment = NO_DIRECTIVE.exec(rest)?.[0];
    const after =
      comment === undefined ? afterDecorator(rest) : rest.slice(comment.length);
    if (after === undefined) {
      return undefined;
    }
    if (comment === undefined) {
      found.push(rest.slice(0, rest.length - after.length));
    }
    rest = after.trimStart();
  }
  return found.map((decorator) => `${decorator}\n`).join("");
}
