/** A stretch of the map's text. `start` is where it begins, which no other part shares. */
export type TextPart = { start: number; text: string; isCode: boolean };

/** The map's text in parts: what stands between backticks is code. */
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of text.matchAll(/`([^`]+)`/g)) {
    parts.push({
      start: end,
      text: text.slice(end, match.index),
      isCode: false,
    });
    parts.push({ start: match.index, text: match[1] ?? "", isCode: true });
    end = match.index + match[0].length;
  }
  parts.push({ start: end, text: text.slice(end), isCode: false });
  return parts.filter((part) => part.text !== "");
}
