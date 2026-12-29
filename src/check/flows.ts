import type { Flow, FlowStep, SystemMap } from "../config/map.types.ts";

export const ID = /^[a-z0-9-]+$/;

/** The names that are there more than once. */
export function repeated(names: string[]): string[] {
  return [
    ...new Set(names.filter((name, index) => names.indexOf(name) !== index)),
  ];
}

/** The steps a reader can play from start to end, each path under the address it is shown at. */
function pathsOf(flow: Flow): { place: string; steps: FlowStep[] }[] {
  return [
    { place: flow.id, steps: flow.steps },
    ...flow.cases.map(({ id, after, steps }) => ({
      place: `${flow.id}/${id}`,
      steps: [...flow.steps.slice(0, after), ...steps],
    })),
  ];
}

/** What is wrong with a step. `place` names where it is: `The flow order`. */
export function checkStep({
  place,
  step,
  signals,
  boxes,
}: {
  place: string;
  step: FlowStep;
  signals: Set<string>;
  boxes: Set<string>;
}): string[] {
  const { signals: moving = [], boxes: working = [] } = step;
  return [
    ...moving
      .filter((signal) => !signals.has(signal))
      .map((signal) => `${place} moves "${signal}", which no arrow carries.`),
    ...working
      .filter((box) => !boxes.has(box))
      .map((box) => `${place} uses "${box}", which is no box.`),
    ...(moving.length + working.length === 0
      ? [`${place} has a step that lights nothing up: "${step.text}"`]
      : []),
  ];
}

type Arrows = SystemMap["connections"];

/** Whether a signal sets out from one box, and passes along all of its arrows from there. */
function isOneMove(arrows: Arrows): boolean {
  return arrows.some((start) => {
    const reached = new Set([start.from]);
    for (const box of reached) {
      for (const { from, to } of arrows) {
        if (from === box) {
          reached.add(to);
        }
      }
    }
    return arrows.every(({ from }) => reached.has(from));
  });
}

/** What is wrong with the names of the arrows: a step that names one lights every arrow of that name. */
function checkSignals(connections: Arrows): string[] {
  return repeated(connections.map(({ signal }) => signal)).flatMap((signal) => {
    const arrows = connections.filter((arrow) => arrow.signal === signal);
    const named = arrows.map(({ from, to }) => `${from} to ${to}`).join(", ");
    return isOneMove(arrows)
      ? []
      : [
          `The signal "${signal}" is on arrows that do not all leave one box or follow on from it: ${named}. A step that names it lights them all, so give each a signal of its own.`,
        ];
  });
}

/** What is wrong with a system's flows, whatever they say. */
export function checkFlows({
  flows: groups,
  nodes,
  connections,
}: Pick<SystemMap, "flows" | "nodes" | "connections">): string[] {
  const flows = groups.flatMap((group) => group.flows);
  const signals = new Set(connections.map(({ signal }) => signal));
  const boxes = new Set(Object.keys(nodes));
  if (flows.length === 0) {
    return ["The system has no flows. Write the first one."];
  }

  const ids = flows.flatMap(({ id, cases }) => [
    id,
    ...cases.map((flowCase) => flowCase.id),
  ]);
  return [
    ...checkSignals(connections),
    ...groups
      .filter((group) => group.flows.length === 0)
      .map(({ title }) => `The group of flows "${title}" is empty.`),
    ...repeated(groups.map(({ title }) => title)).map(
      (title) => `Two groups of flows are called "${title}".`
    ),
    ...[...new Set(ids)]
      .filter((id) => !ID.test(id))
      .map((id) => `The id "${id}" can hold only a-z, 0-9 and hyphens.`),
    ...repeated(flows.map(({ id }) => id)).map(
      (id) => `Two flows have the id "${id}".`
    ),
    ...flows.flatMap((flow) =>
      repeated(flow.cases.map(({ id }) => id)).map(
        (id) => `The flow ${flow.id} has two cases with the id "${id}".`
      )
    ),
    ...flows
      .filter(({ steps }) => steps.length === 0)
      .map(({ id }) => `The flow ${id} has no steps.`),
    ...flows.flatMap((flow) =>
      flow.cases.flatMap(({ id, after, steps }) => [
        ...(after < 0 || after > flow.steps.length
          ? [
              `The case ${flow.id}/${id} leaves after step ${after}, which the flow does not have.`,
            ]
          : []),
        ...(steps.length === 0
          ? [`The case ${flow.id}/${id} has no steps.`]
          : []),
      ])
    ),
    ...flows.flatMap((flow) => [
      ...flow.steps.flatMap((step) =>
        checkStep({ place: `The flow ${flow.id}`, step, signals, boxes })
      ),
      ...flow.cases.flatMap(({ id, steps }) =>
        steps.flatMap((step) =>
          checkStep({
            place: `The flow ${flow.id}/${id}`,
            step,
            signals,
            boxes,
          })
        )
      ),
      ...pathsOf(flow).flatMap(({ place, steps }) =>
        repeated(steps.map(({ text }) => text)).map(
          (text) => `The flow ${place} says the same in two steps: "${text}"`
        )
      ),
    ]),
  ];
}
