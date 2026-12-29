import type { SystemMap } from "../config/map.types.ts";

/** The arrows of the system's drawing that lead nowhere. */
export function checkSystem({ nodes, connections }: SystemMap): string[] {
  const lost = connections.flatMap(({ signal, from, to }) =>
    [from, to]
      .filter((id) => !Object.hasOwn(nodes, id))
      .map((id) => `The arrow of "${signal}" ends at "${id}", which is no box.`)
  );
  const empty =
    Object.keys(nodes).length === 0 ? ["The system has no boxes."] : [];
  return [...empty, ...lost];
}
