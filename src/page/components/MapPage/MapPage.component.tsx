import { AnswersContext, useAnswersState } from "#page/answers.hooks.ts";
import {
  ComponentsContext,
  DEFAULT_COMPONENTS,
} from "#page/components.hooks.ts";
import { ArrowHeads } from "../Drawing/ArrowHeads.component.tsx";
import { useFocusInSight } from "./MapPage.hooks.ts";
import type { MapPageProps } from "./MapPage.types.ts";
import { MapViews } from "./MapViews.component.tsx";

/** The whole map: the running system, the codebase and whatever else it has, one at a time. */
export function MapPage({ map, components }: MapPageProps) {
  const { asked, state } = useAnswersState(map);
  useFocusInSight();

  return (
    <ComponentsContext value={{ ...DEFAULT_COMPONENTS, ...components }}>
      <AnswersContext value={state}>
        <ArrowHeads />
        <MapViews map={asked} />
      </AnswersContext>
    </ComponentsContext>
  );
}
