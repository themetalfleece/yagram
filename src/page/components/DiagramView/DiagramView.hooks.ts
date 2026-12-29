import { type MouseEvent, useState } from "react";

/** The step a drawing is on, and what pressing another one's button does. */
export function useSteps(count: number) {
  const [given, setStepIndex] = useState(0);
  // An answer that is changed may have fewer steps than before.
  const stepIndex = Math.max(0, Math.min(given, count - 1));

  function handleStep(event: MouseEvent<HTMLButtonElement>) {
    setStepIndex(Number(event.currentTarget.value));
  }

  return { stepIndex, setStepIndex, handleStep };
}
