import { SequenceDrawing } from "../SequenceDrawing/SequenceDrawing.component.tsx";
import { useSteps } from "./DiagramView.hooks.ts";
import type { SequenceViewProps } from "./DiagramView.types.ts";
import { StepCode } from "./StepCode.component.tsx";

/** A sequence, with the code of the message that is pressed. */
export function SequenceView({
  id,
  sequence: { label, actors, messages },
}: SequenceViewProps) {
  const { stepIndex, setStepIndex } = useSteps(messages.length);

  return (
    <>
      <SequenceDrawing
        id={`${id}-drawing`}
        label={label}
        actors={actors}
        rows={messages.map(({ code: _, ...message }, step) => ({
          ...message,
          step,
        }))}
        stepIndex={stepIndex}
        onStep={setStepIndex}
      />
      <StepCode
        codes={messages.map(({ code }) => code)}
        stepIndex={stepIndex}
      />
    </>
  );
}
