import type { Box } from "#config/map.types.ts";
import type {
  PageDrawing,
  PageSystem,
  PageTourStep,
} from "#config/page-map.types.ts";

/** What stands after the last step: everything, and nothing new. */
const END: PageTourStep = {
  title: "The whole system",
  texts: [
    "These are all its parts. Pick any box to read more of it, or choose something that happens and watch it move through them.",
  ],
  adds: [],
  arrows: [],
  code: undefined,
  flow: undefined,
};

export function stepsOf({ tour }: PageSystem): PageTourStep[] {
  return [...tour, END];
}

function holds({ zone, box }: { zone: Box; box: Box }): boolean {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  return (
    x > zone.x &&
    x < zone.x + zone.width &&
    y > zone.y &&
    y < zone.y + zone.height
  );
}

/**
 * What the new arrows of a step are called in the tour's drawing. Two arrows may share a signal, and
 * a step can bring only one of them.
 */
export function signalsOfStep({ arrows }: PageTourStep): string[] {
  return arrows.map(String);
}

/**
 * The drawing with what the tour has added up to a step, each part where it will stay. Each arrow
 * goes by its own number, as `signalsOfStep` names it.
 */
export function drawingAt({
  system,
  stepIndex,
}: {
  system: PageSystem;
  stepIndex: number;
}): PageDrawing {
  if (stepIndex >= system.tour.length) {
    return system;
  }
  const steps = system.tour.slice(0, stepIndex + 1);
  const ids = new Set(steps.flatMap(({ adds }) => adds));
  const arrows = new Set(steps.flatMap((step) => step.arrows));
  const nodes = Object.entries(system.nodes).filter(([id]) => ids.has(id));
  return {
    ...system,
    label: `What the tour has shown so far: ${nodes.map(([, { title }]) => title).join(", ")}`,
    nodes: Object.fromEntries(nodes),
    connections: system.connections
      .map((arrow, index) => ({ ...arrow, signal: String(index) }))
      .filter((_, index) => arrows.has(index)),
    zones: system.zones.filter((zone) =>
      nodes.some(([, { box }]) => holds({ zone: zone.box, box }))
    ),
  };
}

/** What each new arrow of a step carries, and between which boxes. */
export function linksOfStep({
  system: { nodes, connections },
  step,
}: {
  system: PageSystem;
  step: PageTourStep;
}): string[] {
  return step.arrows.flatMap((index) => {
    const arrow = connections[index];
    return arrow?.label === undefined
      ? []
      : [
          `${nodes[arrow.from]?.title} → ${nodes[arrow.to]?.title}: ${arrow.label.text}`,
        ];
  });
}
