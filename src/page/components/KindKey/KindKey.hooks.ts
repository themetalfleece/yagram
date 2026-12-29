import { useState } from "react";
import type { NodeKind } from "#config/map.types.ts";
import type { PageNode } from "#config/page-map.types.ts";
import { kindsOf } from "./KindKey.data.ts";
import type { KindToggleProps } from "./KindKey.types.ts";

/** Which kinds of box a drawing is narrowed to. None, as at first, leaves all in sight. */
export function useKinds(nodes: Record<string, PageNode>) {
  const [picked, setPicked] = useState<NodeKind[]>([]);

  function handleToggle(kind: NodeKind) {
    setPicked((current) =>
      current.includes(kind)
        ? current.filter((each) => each !== kind)
        : [...current, kind]
    );
  }

  return {
    // The tour draws a box at a time, and one without a button could not be let go.
    kinds: kindsOf(nodes).filter((kind) => picked.includes(kind)),
    handleToggle,
  };
}

export function useKindToggle({
  kind,
  onToggle,
}: Pick<KindToggleProps, "kind" | "onToggle">) {
  function handleClick() {
    onToggle(kind);
  }

  return { handleClick };
}
