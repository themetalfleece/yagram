import type { PageStep, PageStoryPath } from "#config/page-map.types.ts";

/** The steps of a way through a workflow, on the system's drawing or on its own. */
export function stepsOf({ steps, diagram }: PageStoryPath): PageStep[] {
  return diagram?.kind === "graph" ? diagram.steps : steps;
}

/** The indexes of the steps that the other way does not have, or none when that has no steps. */
export function ownSteps({
  path,
  other,
}: {
  path: PageStoryPath;
  other: PageStoryPath | undefined;
}): Set<number> {
  const others = new Set(
    (other === undefined ? [] : stepsOf(other)).map(({ text }) => text)
  );
  return new Set(
    others.size === 0
      ? []
      : stepsOf(path).flatMap(({ text }, index) =>
          others.has(text) ? [] : [index]
        )
  );
}
