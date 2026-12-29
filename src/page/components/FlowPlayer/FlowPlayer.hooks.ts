import { type MouseEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { heldBarOf, showWithin } from "#page/scroll.ts";
import type { FlowPlayerProps } from "./FlowPlayer.types.ts";

/** What the buttons of the player do. `stepsRef` goes on the list of steps. */
export function useFlowPlayer({
  shown: { flow, flowCase },
  stepIndex,
  onStep,
  onOpen,
}: Pick<FlowPlayerProps, "shown" | "stepIndex" | "onStep" | "onOpen">) {
  const stepsRef = useRef<HTMLOListElement>(null);
  const here = JSON.stringify([flow.id, flowCase?.id]);
  const hereAtStep = JSON.stringify([here, stepIndex]);
  /** Where the cases were opened in place of the steps. Elsewhere, as at the next step, the steps show. */
  const [casesAt, setCasesAt] = useState<string>();
  const hasCases = casesAt === hereAtStep;
  const lastHere = useRef<string>(undefined);

  function handleSwitch(event: MouseEvent<HTMLButtonElement>) {
    setCasesAt(event.currentTarget.value === "cases" ? hereAtStep : undefined);
  }

  // React may run the effects of a player twice when it opens: both times it is one that opens.
  useEffect(
    () => () => {
      lastHere.current = undefined;
    },
    []
  );

  // An answer makes the flow it is on anew, and has scrolled to itself by then.
  useEffect(() => {
    const steps = stepsRef.current;
    const frame = steps?.closest("[data-list]");
    if (hasCases || !frame) {
      return;
    }
    const isOpened = lastHere.current !== here;
    lastHere.current = here;
    // The answer that opened the flow has the focus, and the list is at it. While someone is in another
    // window, only the document says so: `:focus` matches nothing then.
    const active = document.activeElement;
    if (
      isOpened &&
      active?.parentElement === frame &&
      active.matches("[data-answer]")
    ) {
      return;
    }
    const pressed = steps?.querySelector('[aria-pressed="true"]');
    // With the first step, the flow's own title. The answers on a flow that is opened are over it.
    const top = [...frame.children].find(
      (part) => isOpened || part.contains(steps)
    );
    const isAtTop = stepIndex === 0;
    if (isAtTop && top) {
      showWithin({ frame, targets: [top] });
    }
    // Under a long title the first step can be below the list's edge. An answer over it comes first.
    if (pressed && (!isAtTop || top?.contains(pressed))) {
      showWithin({ frame, targets: [pressed] });
    }
  }, [here, stepIndex, hasCases]);

  function handleStep(event: MouseEvent<HTMLButtonElement>) {
    onStep(Number(event.currentTarget.value));
  }

  /** Takes a case, or the usual path again when its case is pressed once more. */
  function handleCase(event: MouseEvent<HTMLButtonElement>) {
    const id = event.currentTarget.value;
    const picked = flow.cases.find((candidate) => candidate.id === id);
    // Drawn at once, so the step it starts at can take the focus: the pressed button goes away.
    flushSync(() => {
      setCasesAt(undefined);
      onOpen({ flow, flowCase: picked === flowCase ? undefined : picked });
    });
    const step = stepsRef.current?.querySelector<HTMLElement>(
      '[aria-pressed="true"]'
    );
    // Under a bar that says the step, the page has gone to the drawing and stays there. Who presses a
    // key has to see where the focus is.
    const isKey = event.detail === 0;
    step?.focus({ preventScroll: !isKey && heldBarOf(step) !== undefined });
  }

  return {
    stepsRef,
    hasCases,
    handleStep,
    handleCase,
    handleSwitch,
  };
}
