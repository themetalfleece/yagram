import { flowAddress, TOUR_ADDRESS } from "#config/addresses.ts";
import { useComponents } from "#page/components.hooks.ts";
import { withKeys } from "#page/model/keys.ts";
import { AnswerNotes } from "../AnswerView/AnswerNotes.component.tsx";
import { Band } from "../Band/Band.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { Legend } from "../Legend/Legend.component.tsx";
import { Stage } from "../Stage/Stage.component.tsx";
import { StepBar } from "../StepBar/StepBar.component.tsx";
import { InspectedDrawing } from "../SystemDrawing/InspectedDrawing.component.tsx";
import { TourStep } from "./TourStep.component.tsx";
import {
  drawingAt,
  linksOfStep,
  signalsOfStep,
  stepsOf,
} from "./TourView.data.ts";
import { useTour } from "./TourView.hooks.ts";
import type { TourViewProps } from "./TourView.types.ts";
import styles from "./TourView.module.css";

/** Builds the system's drawing up from nothing, and says of each part why it is there. */
export function TourView({
  system,
  stepIndex,
  flowsAddress,
  onStep,
}: TourViewProps) {
  const { Button, Surface } = useComponents();
  const steps = stepsOf(system);
  const { textRef, handleStep, handleAll } = useTour({
    stepIndex,
    count: steps.length,
    onStep,
  });
  const step = steps[stepIndex];
  if (step === undefined) {
    return null;
  }

  const isDone = stepIndex === steps.length - 1;
  const drawing = drawingAt({ system, stepIndex });
  const joining = {
    text: step.title,
    boxes: step.adds,
    signals: signalsOfStep(step),
  };
  const atWork = step.flow && {
    address: flowAddress(step.flow.id),
    words: `See it at work: ${step.flow.title}`,
  };
  const flows = { address: flowsAddress, words: "See what happens when…" };

  return (
    <Band
      title="The system, one part at a time"
      isFitted
      aside={
        <Button
          id="tour-all"
          appearance="secondary"
          aria-disabled={isDone}
          onClick={handleAll}
        >
          View all
        </Button>
      }
    >
      <Stage
        isFitted
        isTextFirst
        bar={
          <StepBar
            id="tour-"
            isBrief
            texts={steps.map(({ title }) => title)}
            stepIndex={stepIndex}
            onStep={onStep}
          />
        }
        drawing={
          <>
            <Legend
              busy="new in this step"
              used="what it connects to"
              isShown={!isDone}
            />
            <InspectedDrawing
              id="tour-drawing"
              title="The system so far"
              detailsId="tour-node-details"
              system={drawing}
              path={[joining]}
              step={joining}
              added={step.adds}
              opensFor={stepIndex}
              isFitted
              isShown
            />
          </>
        }
      >
        <AnswerNotes address={TOUR_ADDRESS} />
        <Surface className={styles.card}>
          <div className={styles.step} ref={textRef}>
            <TourStep
              step={step}
              links={linksOfStep({ system, step })}
              next={isDone ? flows : atWork}
            />
          </div>
          <ol className={styles.steps} id="tour-steps">
            {withKeys(steps, ({ title }) => title).map(
              ({ key, item }, index) => (
                <li key={key}>
                  <Button
                    appearance="secondary"
                    value={String(index)}
                    aria-pressed={index === stepIndex}
                    onClick={handleStep}
                    className={styles.jump}
                  >
                    <span>
                      <FormattedText>{`${index + 1}. ${item.title}`}</FormattedText>
                    </span>
                  </Button>
                </li>
              )
            )}
          </ol>
        </Surface>
      </Stage>
    </Band>
  );
}
