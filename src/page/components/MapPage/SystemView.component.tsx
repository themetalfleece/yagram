import { TOUR_ADDRESS } from "#config/addresses.ts";
import { useComponents } from "#page/components.hooks.ts";
import { hashOf } from "#page/model/flow-finder.ts";
import { pathOf, sequenceOf } from "#page/model/relations.ts";
import { AnswerNotes } from "../AnswerView/AnswerNotes.component.tsx";
import { Band } from "../Band/Band.component.tsx";
import { FlowFinder } from "../FlowFinder/FlowFinder.component.tsx";
import { labelOf } from "../FlowFinder/FlowFinder.data.ts";
import { FlowResults } from "../FlowFinder/FlowResults.component.tsx";
import { FlowPlayer } from "../FlowPlayer/FlowPlayer.component.tsx";
import { Legend } from "../Legend/Legend.component.tsx";
import { SequenceDrawing } from "../SequenceDrawing/SequenceDrawing.component.tsx";
import { Stage } from "../Stage/Stage.component.tsx";
import { StepBar } from "../StepBar/StepBar.component.tsx";
import { InspectedDrawing } from "../SystemDrawing/InspectedDrawing.component.tsx";
import { TourView } from "../TourView/TourView.component.tsx";
import { useSequence } from "./MapPage.hooks.ts";
import type { SystemViewProps } from "./MapPage.types.ts";
import { Parts } from "./Parts.component.tsx";
import styles from "./MapPage.module.css";

/** The running system: its flows on one drawing, and whatever else the map tells of it. */
export function SystemView({
  system,
  places,
  shown,
  state,
  onOpen,
  onStep,
  onTourStep,
  onQueryChange,
}: SystemViewProps) {
  const { isSequence, handleSequence } = useSequence();
  const { Button } = useComponents();
  const { view, stepIndex, query } = state;
  const path = pathOf(shown);

  return (
    <>
      {state.parts.system === TOUR_ADDRESS && (
        <TourView
          system={system}
          stepIndex={state.tourIndex}
          flowsAddress={hashOf(shown)}
          onStep={onTourStep}
        />
      )}
      <Band
        title="What happens when…"
        isHidden={state.parts.system !== undefined}
        isFitted
        aside={
          <FlowFinder
            groups={system.flows}
            hint={system.searchHint}
            shown={shown}
            query={query}
            onQueryChange={onQueryChange}
            onOpen={onOpen}
          />
        }
      >
        <FlowResults
          groups={system.flows}
          places={places}
          shown={shown}
          query={query}
          onOpen={onOpen}
        />
        <Stage
          isFitted
          bar={
            <StepBar
              title={labelOf(shown)}
              texts={path.map(({ text }) => text)}
              stepIndex={stepIndex}
              onStep={onStep}
            />
          }
          drawing={
            <>
              <Legend
                busy="busy in this step"
                used="used by another step"
                isShown={!isSequence}
              >
                <Button
                  id="show-sequence"
                  className={styles.toggle}
                  appearance="secondary"
                  size="sm"
                  aria-pressed={isSequence}
                  onClick={handleSequence}
                >
                  Show as a sequence
                </Button>
              </Legend>
              {isSequence ? (
                <SequenceDrawing
                  id="system-sequence"
                  label={`${shown.flow.title}, step by step from top to bottom.`}
                  {...sequenceOf({ system, path })}
                  stepIndex={stepIndex}
                  onStep={onStep}
                />
              ) : (
                <InspectedDrawing
                  detailsId="node-details"
                  isFitted
                  system={system}
                  path={path}
                  step={path[stepIndex]}
                  isShown={
                    view === "system" && state.parts.system === undefined
                  }
                />
              )}
            </>
          }
        >
          <AnswerNotes address={hashOf(shown)} />
          <FlowPlayer
            key={shown.flow.id}
            citations={system.citations}
            shown={shown}
            path={path}
            stepIndex={stepIndex}
            onStep={onStep}
            onOpen={onOpen}
          />
        </Stage>
      </Band>
      <Parts
        parts={system.parts}
        system={system}
        shown={view === "system" ? state.parts.system : undefined}
        item={state.item}
      />
    </>
  );
}
