import type { StepBarProps } from "./StepBar.types.ts";

/** What the buttons for the step before and the one after do. */
export function useStepBar({
  texts,
  stepIndex,
  onStep,
}: Pick<StepBarProps, "texts" | "stepIndex" | "onStep">) {
  // On the first step the button stays focusable, and does nothing.
  function handleBack() {
    onStep(Math.max(stepIndex - 1, 0));
  }

  function handleNext() {
    onStep((stepIndex + 1) % texts.length);
  }

  return { handleBack, handleNext };
}
