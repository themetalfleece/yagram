import { NODE_KINDS, type NodeKind } from "#config/map.types.ts";
import type { PageNode } from "#config/page-map.types.ts";

/** The kinds a drawing has a box of, in the order of the key. */
export function kindsOf(nodes: Record<string, PageNode>): NodeKind[] {
  const drawn = new Set(Object.values(nodes).map(({ kind }) => kind));
  return NODE_KINDS.filter((kind) => drawn.has(kind));
}
