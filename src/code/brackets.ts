import { STRING } from "./comments.ts";

const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/** What stands in the bracket a text starts with, and what follows it. */
export function bracketAt(
  text: string
): { inside: string; after: string } | undefined {
  const open = text[0] ?? "";
  const close = PAIRS[open];
  let depth = 0;
  for (let index = 0; close !== undefined && index < text.length; index += 1) {
    const letter = text[index] ?? "";
    if (/["'`]/.test(letter)) {
      const string = new RegExp(`^(?:${STRING.source})`).exec(
        text.slice(index)
      );
      index += (string?.[0].length ?? 1) - 1;
    } else if (letter === open) {
      depth += 1;
    } else if (letter === close) {
      depth -= 1;
      if (depth === 0) {
        return { inside: text.slice(1, index), after: text.slice(index + 1) };
      }
    }
  }
  return undefined;
}
