import type { CatalogSection, SystemMap, Told } from "../config/map.types.ts";
import type { SourceItem } from "../sources/source.types.ts";

/** The names flows and their cases tell of, by list. */
function toldByList({ flows }: SystemMap): Map<string, Set<string>> {
  const all = new Map<string, Set<string>>();
  for (const flow of flows.flatMap((group) => group.flows)) {
    for (const { tells = {} } of [flow, ...flow.cases]) {
      for (const [list, names] of Object.entries(tells)) {
        all.set(list, new Set([...(all.get(list) ?? []), ...names]));
      }
    }
  }
  return all;
}

/** What the code and the documents hold that no flow tells, and what a flow names that is gone. */
export function checkTold({
  system,
  catalogs,
  told,
  items,
}: {
  system: SystemMap;
  catalogs: CatalogSection[];
  told: Told[];
  items: Map<string, SourceItem[]>;
}): string[] {
  const lists = [...catalogs, ...told];
  const mustBeTold = [
    ...catalogs.filter(({ isTold }) => isTold === true),
    ...told,
  ];
  const byList = toldByList(system);
  const excused = system.untold ?? [];
  const allTold = new Set([...byList.values()].flatMap((names) => [...names]));
  const allInCode = new Set(
    lists.flatMap(({ id }) => (items.get(id) ?? []).map(({ name }) => name))
  );

  const unknownLists = [...byList.keys()]
    .filter((list) => !lists.some(({ id }) => id === list))
    .map((list) => `A flow tells of "${list}", which is no list of the map.`);
  // Two lists can hold one name, of which a flow may tell only the one.
  const untold = mustBeTold.map(({ id, noun }) => ({
    id,
    noun,
    names: new Set(
      (items.get(id) ?? [])
        .map(({ name }) => name)
        .filter((name) => byList.get(id)?.has(name) !== true)
    ),
  }));
  const missing = untold.flatMap(({ id, noun, names }) =>
    [...names]
      .filter(
        (name) =>
          !excused.some(
            ({ name: other, list = id }) => other === name && list === id
          )
      )
      .map(
        (name) =>
          `No flow tells the ${noun} ${name}. Tell it, or say why not in the system's untold.`
      )
  );
  const gone = lists.flatMap(({ id, noun }) => {
    const names = new Set((items.get(id) ?? []).map(({ name }) => name));
    return [...(byList.get(id) ?? [])]
      .filter((name) => !names.has(name))
      .map((name) => `A flow names the ${noun} ${name}, which is gone.`);
  });
  const amiss = excused.flatMap(({ name, list }) => {
    const holders = untold
      .filter(({ id, names }) => names.has(name) && (list ?? id) === id)
      .map(({ id }) => id);
    if (list !== undefined) {
      return holders.length > 0
        ? []
        : [
            `Take ${name} of "${list}" out of untold: a flow tells it, it is gone, or no such list needs it told.`,
          ];
    }
    if (holders.length > 1) {
      return [
        `${name} in untold is of more than one list: ${holders.join(", ")}. Give it the \`list\` that is meant, and each other one that no flow tells an entry of its own.`,
      ];
    }
    return holders.length === 0 && (allTold.has(name) || !allInCode.has(name))
      ? [`Take ${name} out of untold: a flow tells it, or it is gone.`]
      : [];
  });
  return [...unknownLists, ...missing, ...gone, ...amiss];
}
