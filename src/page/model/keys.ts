/** Gives each item a key of its own from its text, also where two say the same. */
export function withKeys<Item>(
  items: Item[],
  textOf: (item: Item) => string
): { key: string; item: Item }[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const text = textOf(item);
    const count = seen.get(text) ?? 0;
    seen.set(text, count + 1);
    return { key: `${count} ${text}`, item };
  });
}

/** The same for lines of text. */
export function lineKeys(lines: string[]): { key: string; item: string }[] {
  return withKeys(lines, (line) => line);
}
