import { useComponents } from "#page/components.hooks.ts";
import { withKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { Stage } from "../Stage/Stage.component.tsx";
import { StepBar } from "../StepBar/StepBar.component.tsx";
import { InspectedDrawing } from "../SystemDrawing/InspectedDrawing.component.tsx";
import { useSteps } from "./DiagramView.hooks.ts";
import type { SteppedDrawingProps } from "./DiagramView.types.ts";
import { StepCode } from "./StepCode.component.tsx";
import styles from "./DiagramView.module.css";

/** What happens, with the drawing lit up for the step that is pressed and the code it was read from. */
export function SteppedDrawing({
  id,
  drawing,
  steps,
  isShown,
  marked,
}: SteppedDrawingProps) {
  const { Button } = useComponents();
  const { stepIndex, setStepIndex, handleStep } = useSteps(steps.length);

  return (
    <Stage
      bar={
        <StepBar
          id={`${id}-`}
          texts={steps.map(({ text }) => text)}
          stepIndex={stepIndex}
          onStep={setStepIndex}
        />
      }
      drawing={
        <>
          <InspectedDrawing
            detailsId={`${id}-node-details`}
            title={`Diagram: ${drawing.label}`}
            id={`${id}-drawing`}
            system={drawing}
            path={steps}
            step={steps[stepIndex]}
            isShown={isShown}
          />
          <div className={styles.shown}>
            <StepCode
              codes={steps.map(({ code }) => code)}
              stepIndex={stepIndex}
            />
          </div>
        </>
      }
    >
      <ol id={`${id}-steps`} className={styles.steps}>
        {withKeys(steps, ({ text }) => text).map(({ key, item }, index) => (
          <li key={key}>
            <Button
              appearance="secondary"
              value={String(index)}
              aria-pressed={index === stepIndex}
              onClick={handleStep}
              className={styles.step}
            >
              <span>
                {`${index + 1}. `}
                {marked?.indexes.has(index) === true && (
                  <strong className={styles.mark}>{marked.word}: </strong>
                )}
                <FormattedText>{item.text}</FormattedText>
              </span>
            </Button>
          </li>
        ))}
      </ol>
    </Stage>
  );
}
