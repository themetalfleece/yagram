/** The id of a flow's row in the menu, which the button names while the keys are on it. */
export function optionIdOf(flow: string): string {
  return `flow-option-${flow}`;
}

/** The row a key leads to, or nothing for a key that moves nowhere. */
export function movedTo({
  key,
  ids,
  active,
}: {
  key: string;
  ids: string[];
  active: string;
}): string | undefined {
  const at = ids.indexOf(active);
  const last = ids.length - 1;
  const places: Record<string, number> = {
    ArrowDown: Math.min(at + 1, last),
    ArrowUp: Math.max(at - 1, 0),
    PageDown: Math.min(at + 10, last),
    PageUp: Math.max(at - 10, 0),
    Home: 0,
    End: last,
  };
  const place = places[key];
  return place === undefined ? undefined : ids[place];
}

/**
 * The next row after the one the keys are on whose words start with what is typed, coming round to
 * the first. While somebody types on, the row they are on may match still.
 */
export function typedTo({
  typed,
  rows,
  active,
}: {
  typed: string;
  rows: { id: string; words: string }[];
  active: string;
}): string | undefined {
  const at = rows.findIndex(({ id }) => id === active);
  const from = typed.length > 1 ? at : at + 1;
  const ordered = [...rows.slice(from), ...rows.slice(0, from)];
  return ordered.find(({ words }) =>
    words.toLowerCase().startsWith(typed.toLowerCase())
  )?.id;
}
