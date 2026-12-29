import { type MouseEvent, useEffect, useRef } from "react";
import type { TourViewProps } from "./TourView.types.ts";

/** What the tour's buttons do. `textRef` goes on what the step says. */
export function useTour({
  stepIndex,
  count,
  onStep,
}: Pick<TourViewProps, "stepIndex" | "onStep"> & {
  /** How many steps there are. */
  count: number;
}) {
  const textRef = useRef<HTMLDivElement>(null);
  const lastIndex = useRef(stepIndex);

  // Another step is read from its top, also where the page was scrolled down to the drawing.
  useEffect(() => {
    if (lastIndex.current !== stepIndex) {
      lastIndex.current = stepIndex;
      textRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [stepIndex]);

  function handleStep(event: MouseEvent<HTMLButtonElement>) {
    onStep(Number(event.currentTarget.value));
  }

  // On the last step the button stays focusable, and does nothing.
  function handleAll() {
    onStep(count - 1);
  }

  return { textRef, handleStep, handleAll };
}
