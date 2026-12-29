import type {
  ChangedItem,
  ChangedLine,
  ChangedSection,
} from "../config/page-map.types.ts";
import { type OrderedSteps, stepChanges } from "./step-changes.ts";

/** Something of a map as a comparison reads it: what identifies it, and what is said of it. */
export type Compared = {
  id: string;
  /**
   * What it keeps when its words change, though another can have it too: an arrow's two boxes. What
   * says the most is first.
   */
  kin?: string[] | undefined;
  title: string;
  /** Each fact by its label, in the order to show them. */
  facts: Map<string, string | string[]>;
  /** What it does in order, shown after its facts. */
  path?: OrderedSteps | undefined;
  address?: string | undefined;
};

/** What says which arrow it is, of several between two boxes. */
export const CARRIES = "Carries";

/** A list in one line: names with commas between them, sentences one after the other. */
function listed(items: string[]): string {
  return items
    .map((item, index) => {
      const isLast = index === items.length - 1;
      return isLast || /[.!?]$/.test(item) ? item : `${item},`;
    })
    .join(" ");
}

function textOf(fact: string | string[] | undefined): string | undefined {
  const text = typeof fact === "string" ? fact : fact && listed(fact);
  return text === "" ? undefined : text;
}

/** What differs in one fact. Of a list, only the names that came or went. */
function changedLine({
  label,
  before,
  after,
}: {
  label: string;
  before: string | string[] | undefined;
  after: string | string[] | undefined;
}): ChangedLine[] {
  if (textOf(before) === textOf(after)) {
    return [];
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const gone = before.filter((name) => !after.includes(name));
    const come = after.filter((name) => !before.includes(name));
    // The same names in another order say nothing new.
    return gone.length + come.length === 0
      ? []
      : [{ label, before: textOf(gone), after: textOf(come) }];
  }
  return [{ label, before: textOf(before), after: textOf(after) }];
}

/** Every fact of something that is new or gone, on the side it is on. */
function allLines({
  item: { title, facts, path },
  side,
}: {
  item: Compared;
  side: "before" | "after";
}): ChangedLine[] {
  const said = [...facts].flatMap(([label, fact]) => {
    const text = textOf(fact);
    // Its title is already said.
    return text === undefined || text === title
      ? []
      : [{ label, before: undefined, after: undefined, [side]: text }];
  });
  const steps = { before: [], after: [], [side]: path?.steps ?? [] };
  return [...said, ...stepChanges({ ...path, ...steps })];
}

/** The one that something new was before, where a single one of its kin came as a single one went. */
function reworded({
  before,
  after,
}: {
  before: Compared[];
  after: Compared[];
}): Map<string, Compared> {
  const earlier = new Set(before.map(({ id }) => id));
  const later = new Set(after.map(({ id }) => id));
  let come = after.filter(({ id }) => !earlier.has(id));
  let gone = before.filter(({ id }) => !later.has(id));
  const found = new Map<string, Compared>();
  const levels = Math.max(0, ...come.map(({ kin = [] }) => kin.length));
  for (let level = 0; level < levels; level += 1) {
    for (const item of come) {
      const kin = item.kin?.[level];
      const [was, ...others] = gone.filter((each) => each.kin?.[level] === kin);
      const isAlone =
        come.filter((each) => each.kin?.[level] === kin).length === 1;
      if (
        kin !== undefined &&
        was !== undefined &&
        others.length === 0 &&
        isAlone
      ) {
        found.set(item.id, was);
      }
    }
    const paired = new Set(found.values());
    come = come.filter(({ id }) => !found.has(id));
    gone = gone.filter((each) => !paired.has(each));
  }
  return found;
}

/** What came, changed or went between two lists, in the order of the later one. */
export function listChanges({
  title,
  before,
  after,
}: {
  title: string;
  before: Compared[];
  after: Compared[];
}): ChangedSection {
  const earlier = new Map(before.map((item) => [item.id, item]));
  const wasBefore = reworded({ before, after });
  const later = new Set([
    ...after.map(({ id }) => id),
    ...[...wasBefore.values()].map(({ id }) => id),
  ]);

  const current = after.flatMap((item): ChangedItem[] => {
    const { id, facts, path, address } = item;
    const known = earlier.get(id) ?? wasBefore.get(id);
    if (known === undefined) {
      const lines = allLines({ item, side: "after" });
      return [{ id, title: item.title, change: "added", lines, address }];
    }
    const labels = new Set([...facts.keys(), ...known.facts.keys()]);
    const lines = [
      ...[...labels].flatMap((label) =>
        changedLine({
          label,
          before: known.facts.get(label),
          after: facts.get(label),
        })
      ),
      ...stepChanges({
        ...(path ?? known.path),
        before: known.path?.steps ?? [],
        after: path?.steps ?? [],
      }),
    ];
    return lines.length === 0
      ? []
      : [{ id, title: item.title, change: "changed", lines, address }];
  });
  const removed = before
    .filter(({ id }) => !later.has(id))
    .map(
      (item): ChangedItem => ({
        id: item.id,
        title: item.title,
        change: "removed",
        lines: allLines({ item, side: "before" }),
        address: undefined,
      })
    );
  return { title, items: [...current, ...removed] };
}
