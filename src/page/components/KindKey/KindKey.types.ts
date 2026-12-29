import type { NodeKind } from "#config/map.types.ts";
import type { PageNode } from "#config/page-map.types.ts";

export interface KindKeyProps {
  nodes: Record<string, PageNode>;
  /** The kinds the drawing is narrowed to. */
  shown: NodeKind[];
  onToggle: (kind: NodeKind) => void;
}

export interface KindToggleProps {
  kind: NodeKind;
  isShown: boolean;
  onToggle: (kind: NodeKind) => void;
}
