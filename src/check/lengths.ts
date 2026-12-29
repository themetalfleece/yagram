import type { SystemMap } from "../config/map.types.ts";

/** The most a reader takes in at once. Past it a map is complete, and nobody reads it. */
export const MOST = {
  flowSteps: 8,
  flowCases: 8,
  stepLetters: 200,
  tourSteps: 10,
  tourLetters: 280,
} as const;

/** What of a system's flows and tour is too long to follow. */
export function checkLengths({
  flows: groups,
  tour = [],
}: Pick<SystemMap, "flows" | "tour">): string[] {
  const flows = groups.flatMap((group) => group.flows);
  const paths = flows.flatMap(({ id, steps, cases }) => [
    { place: id, steps },
    ...cases.map((flowCase) => ({
      place: `${id}/${flowCase.id}`,
      steps: flowCase.steps,
    })),
  ]);
  return [
    ...paths
      .filter(({ steps }) => steps.length > MOST.flowSteps)
      .map(
        ({ place, steps }) =>
          `The flow ${place} has ${steps.length} steps, and a reader follows ${MOST.flowSteps}. Join the ones a reader sees as one, or split the flow.`
      ),
    ...flows
      .filter(({ cases }) => cases.length > MOST.flowCases)
      .map(
        ({ id, cases }) =>
          `The flow ${id} has ${cases.length} cases, and a reader takes in ${MOST.flowCases}. Join the ones that end alike, and leave out what nobody would notice.`
      ),
    ...paths.flatMap(({ place, steps }) =>
      steps
        .filter(({ text }) => text.length > MOST.stepLetters)
        .map(
          ({ text }) =>
            `A step of the flow ${place} is ${text.length} letters long, and ${MOST.stepLetters} is the most. Keep the one thing it says: "${text}"`
        )
    ),
    ...(tour.length > MOST.tourSteps
      ? [
          `The tour has ${tour.length} steps, and a reader follows ${MOST.tourSteps}. Bring in more boxes at a time.`,
        ]
      : []),
    ...tour
      .filter(({ text }) => text.length > MOST.tourLetters)
      .map(
        ({ title, text }) =>
          `The tour's step "${title}" is ${text.length} letters long, and ${MOST.tourLetters} is the most. Say why the part is there, and leave the rest to its box.`
      ),
  ];
}
