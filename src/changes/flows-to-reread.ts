import { plain } from "../code/claims.ts";
import type { ItemsById } from "../code/describe-map.ts";
import type {
  FlowToReread,
  PageFlow,
  PageMap,
} from "../config/page-map.types.ts";
import type { SourceItem } from "../sources/source.types.ts";

/** A version of a map, with what its sources found. */
type Version = { map: PageMap; items: ItemsById };

/** Something that a flow tells of, with its code or its document in one version. */
type Told = { name: string; text: string | undefined };

/** What a list has under each name, and all it says, which many flows ask for. */
const readLists = new WeakMap<
  SourceItem[],
  {
    byName: Map<string, string | undefined>;
    namesOf: Map<string | undefined, string[]>;
  }
>();

function textsOf(items: SourceItem[]) {
  const known = readLists.get(items);
  if (known !== undefined) {
    return known;
  }
  const byName = new Map(
    items.map(({ name, text }) => [
      name,
      text === undefined ? undefined : plain({ text }),
    ])
  );
  const namesOf = Map.groupBy(byName.keys(), (name) => byName.get(name));
  const read = { byName, namesOf };
  readLists.set(items, read);
  return read;
}

/** What is left of both when all that reads the same is taken off, first of the same name. */
function unpaired({ was, is }: { was: Told[]; is: Told[] }): {
  was: Told[];
  is: Told[];
} {
  const left = [...is];
  function isAlone({ name, text }: Told, isNamed: boolean): boolean {
    const at = left.findIndex(
      (other) =>
        text !== undefined &&
        other.text === text &&
        (!isNamed || other.name === name)
    );
    if (at !== -1) {
      left.splice(at, 1);
    }
    return at === -1;
  }
  const others = was.filter((told) => isAlone(told, true));
  return { was: others.filter((told) => isAlone(told, false)), is: left };
}

/** The names in a list that a flow tells of whose code or document reads differently than before. */
function changedOf({
  names,
  told,
  before,
  after,
}: {
  names: string[];
  /** What it told of before. A name that it got since was read then. */
  told: string[];
  before: SourceItem[];
  after: SourceItem[];
}): string[] {
  function toldOf(name: string, items: SourceItem[]): Told {
    return { name, text: textsOf(items).byName.get(name) };
  }
  // Numbered names move on when one is put before them, and it tells of the same under other ones.
  const left = unpaired({
    was: told.map((name) => toldOf(name, before)),
    is: names.map((name) => toldOf(name, after)),
  });
  const changed = left.is.flatMap(({ name, text }) =>
    text !== undefined &&
    left.was.some((was) => was.name === name && was.text !== undefined)
      ? [name]
      : []
  );
  // One that it tells of no more can have another name since, or be gone. What reads as it did was
  // only taken off, or moved as it is, unless the flow still has the name and so tells of another.
  const { namesOf } = textsOf(after);
  const lost = left.was.flatMap(({ name, text }) =>
    text !== undefined &&
    !left.is.some((is) => is.name === name) &&
    (names.includes(name) || !namesOf.has(text))
      ? [name]
      : []
  );
  const fresh = left.is
    .map(({ name }) => name)
    .filter((name) => !changed.includes(name));
  if (lost.length > 0) {
    return [...changed, ...(fresh.length === 0 ? lost : fresh)];
  }
  // Another number that it told of can be the one that changed, when both moved on.
  return changed.length === 0
    ? []
    : [...changed, ...fresh.filter((name) => told.includes(name))];
}

/** A flow or a case with what it tells. */
export type ToldFlow = Pick<PageFlow, "id" | "title" | "tells"> & {
  /** All it says itself, without its cases. */
  words: string;
};

/** Every flow and case with what it tells, its own steps and all its words, by its id. */
function toldIn({ system }: PageMap): ToldFlow[] {
  const flows = (system?.flows ?? []).flatMap((group) => group.flows);
  return flows
    .flatMap(({ id, title, startedBy, tells, steps, cases }) => [
      { id, title, startedBy, tells, steps },
      ...cases.map((flowCase) => ({
        id: `${id}/${flowCase.id}`,
        title: `${title}: ${flowCase.when}`,
        startedBy: "",
        tells: flowCase.tells,
        steps: flowCase.steps,
      })),
    ])
    .map(({ id, title, startedBy, tells, steps }) => ({
      id,
      title,
      tells,
      words: [title, startedBy, ...steps.map(({ text }) => text)].join("\n"),
    }));
}

/** The flows and cases whose words stayed while something they tell of changed. */
export function flowsToReread({
  before,
  after,
}: {
  before: Version;
  after: Version;
}): FlowToReread[] {
  const earlier = toldIn(before.map);
  return toldIn(after.map).flatMap(({ id, title, tells, words }) => {
    const was = earlier.find((flow) => flow.id === id);
    const told = was?.tells ?? {};
    const lists = new Set([...Object.keys(tells ?? {}), ...Object.keys(told)]);
    const because = [...lists].flatMap((list) =>
      changedOf({
        names: tells?.[list] ?? [],
        told: told[list] ?? [],
        before: before.items.get(list) ?? [],
        after: after.items.get(list) ?? [],
      })
    );
    return because.length === 0 || was?.words !== words
      ? []
      : [{ id, title, because }];
  });
}

/**
 * Whether a flow of a version has these words and tells of all that this one does: `true`, or only
 * `"by name"` where the version lacks the code of one, which a map can be committed before.
 *
 * What it tells of is known by how it reads and not only by its name, as a number moves on when an item
 * is put before it.
 */
export function doesTell({
  flow: { id, words, tells = {} },
  asIn,
  version: { map, items },
  isExact = false,
}: {
  flow: ToldFlow;
  /** What the names of the flow stand for. */
  asIn: Pick<Version, "items">;
  version: Version;
  /** Whether one that reads differently there, or has another name, counts as another. */
  isExact?: boolean;
}): boolean | "by name" {
  const was = toldIn(map).find((flow) => flow.id === id);
  if (was?.words !== words) {
    return false;
  }
  const each = Object.entries(tells).flatMap(([list, names]) => {
    const now = textsOf(asIn.items.get(list) ?? []);
    const then = textsOf(items.get(list) ?? []);
    const told = was.tells?.[list] ?? [];
    return names.map((name): boolean | "by name" => {
      const text = now.byName.get(name);
      if (
        text !== undefined &&
        told.some(
          (other) =>
            then.byName.get(other) === text && (!isExact || other === name)
        )
      ) {
        return true;
      }
      if (!told.includes(name) || (isExact && text !== undefined)) {
        return false;
      }
      if (!then.byName.has(name)) {
        return "by name";
      }
      const other = then.byName.get(name);
      // A number was of something that has another one now, which was not of the same before.
      const holders = other === undefined ? [] : now.namesOf.get(other);
      return !holders?.some(
        (holder) =>
          then.byName.get(holder) !== other &&
          /(?:^|\s)\d+$/.test(holder) &&
          holder.replace(/\d+$/, "") === name.replace(/\d+$/, "")
      );
    });
  });
  if (each.includes(false)) {
    return false;
  }
  return each.includes("by name") ? "by name" : true;
}

/**
 * The flows and cases that an earlier version lacks, or has with other words or fewer to tell: once for
 * each name that they tell of since, and once without any. A flow can get those one by one.
 */
export function laterFlows({
  before,
  after,
}: {
  before: Version | undefined;
  after: Version;
}): ToldFlow[] {
  return toldIn(after.map)
    .flatMap((flow) => {
      const each = Object.entries(flow.tells ?? {}).flatMap(([list, names]) =>
        names.map((name) => ({ ...flow, tells: { [list]: [name] } }))
      );
      // The flow itself too, which can have told of something under another name at first.
      return each.length === 0 ? [] : [{ ...flow, tells: {} }, ...each];
    })
    .filter(
      (flow) =>
        before === undefined ||
        doesTell({ flow, asIn: after, version: before }) !== true
    );
}

/** The flows and cases that a version between two others has, of something that neither tells of. */
export function lostFlows({
  before,
  between,
  after,
}: {
  before: Version | undefined;
  between: Version;
  after: Version;
}): ToldFlow[] {
  const isSaid = (flow: ToldFlow) =>
    doesTell({ flow, asIn: between, version: after, isExact: true }) !== false;
  return laterFlows({ before, after: between }).filter(
    (flow) => isSaid({ ...flow, tells: {} }) && !isSaid(flow)
  );
}
