import type { Workspace } from "#config/page-map.types.ts";
import { importsOf } from "#page/model/relations.ts";
import { ARROW_GAP } from "./WorkspacesDrawing.constants.ts";
import { routesAround } from "./WorkspacesDrawing.route.ts";
import type { ImportArrow } from "./WorkspacesDrawing.types.ts";

type Placed = {
  from: Workspace;
  to: Workspace;
  leavesFor: number;
  comesFrom: number;
};

/** Whether an arrow goes up, from the top of its first box to the bottom of the other. */
function isUpward({ from, to }: Placed): boolean {
  return to.box.y < from.box.y;
}

/** How far across the end of an arrow at a box is: its side is shared out over all that touch it. */
function touchOf({
  arrows,
  arrow,
  end,
}: {
  arrows: Placed[];
  arrow: Placed;
  end: "from" | "to";
}): number {
  const { box } = arrow[end];
  const isTop = isUpward(arrow) === (end === "from");
  const touching = arrows
    .flatMap((other) => [
      { other, end: "from" as const, towards: other.leavesFor },
      { other, end: "to" as const, towards: other.comesFrom },
    ])
    .filter(
      (each) =>
        each.other[each.end] === arrow[end] &&
        (isUpward(each.other) === (each.end === "from")) === isTop
    )
    .toSorted((first, second) => first.towards - second.towards);
  const index = touching.findIndex(
    (each) => each.other === arrow && each.end === end
  );
  return box.x + (box.width * (index + 1)) / (touching.length + 1);
}

/** The arrows with their ways, each side of a box shared out in the order they come and go. */
function routed({
  workspaces,
  arrows,
}: {
  workspaces: Workspace[];
  arrows: Placed[];
}) {
  const pathBetween = routesAround(workspaces.map(({ box }) => box));
  return arrows.map((arrow) => {
    const { from, to } = arrow;
    const isUp = isUpward(arrow);
    const start = {
      x: touchOf({ arrows, arrow, end: "from" }),
      y: isUp ? from.box.y : from.box.y + from.box.height,
    };
    const end = {
      x: touchOf({ arrows, arrow, end: "to" }),
      y: isUp ? to.box.y + to.box.height + ARROW_GAP : to.box.y - ARROW_GAP,
    };
    return { from, to, ...pathBetween({ from: start, to: end }) };
  });
}

/**
 * The curves from each workspace down to the ones it imports, or up to one that is above it, as in
 * a circle of imports. They go around the boxes in between.
 */
export function importArrows(workspaces: Workspace[]): ImportArrow[] {
  const arrows = workspaces.flatMap((from) =>
    importsOf({ workspaces, workspace: from }).map((to) => ({
      from,
      to,
      leavesFor: to.box.x,
      comesFrom: from.box.x,
    }))
  );
  // Which way each goes around the others is known only once it is drawn, and then two that would
  // cross right under their box change places.
  const first = routed({ workspaces, arrows });
  return routed({ workspaces, arrows: first }).map(({ from, to, path }) => ({
    from: from.path,
    to: to.path,
    path,
  }));
}

/** Whether both ends of an arrow are the picked workspace or among those `reached` from it. */
export function isTraced({
  from,
  to,
  picked,
  reached,
}: {
  from: string;
  to: string;
  picked: string;
  reached: Set<string>;
}): boolean {
  return [from, to].every((path) => path === picked || reached.has(path));
}
