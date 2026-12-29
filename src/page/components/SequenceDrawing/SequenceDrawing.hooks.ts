import { useEffect, useRef } from "react";
import { bringPageTo, centerWithin, showWithin } from "#page/scroll.ts";

/** How much of the frame's bottom fades, as its stylesheet has it. */
const FADE = 40;

/** How many pixels one of the drawing's units takes. */
function scaleOf(svg: SVGSVGElement): number {
  return svg.getBoundingClientRect().height / svg.viewBox.baseVal.height;
}

/**
 * Keeps who takes part at the top of the frame. Set past React, which would draw the whole sequence
 * again for each move of the wheel.
 */
function keepHeads({ frame, svg }: { frame: HTMLElement; svg: SVGSVGElement }) {
  const scrolled = frame.scrollTop / scaleOf(svg);
  svg.style.setProperty("--scrolled", String(scrolled));
}

/**
 * Where the sequence scrolls in its frame, keeps who takes part at the top of it, and brings the
 * step's message into sight under them. The ref goes on the frame.
 */
export function useShownStep({
  stepIndex,
  headBottom,
  told,
}: {
  stepIndex: number;
  headBottom: number;
  /** All its messages, which tell one sequence from the next in the same frame. */
  told: string;
}) {
  const frameRef = useRef<HTMLElement>(null);
  const lastStepRef = useRef(stepIndex);
  const lastToldRef = useRef(told);

  useEffect(() => {
    const frame = frameRef.current;
    const svg = frame?.querySelector("svg");
    if (!frame || !svg) {
      return;
    }
    const [scrolling, drawing] = [frame, svg];

    function handleScroll() {
      keepHeads({ frame: scrolling, svg: drawing });
    }

    const sizes = new ResizeObserver(handleScroll);
    sizes.observe(svg);
    frame.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      sizes.disconnect();
      frame.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new step or sequence is what moves it.
  useEffect(() => {
    const frame = frameRef.current;
    const svg = frame?.querySelector("svg");
    if (frame && svg) {
      if (lastToldRef.current !== told) {
        frame.scrollTop = 0;
        lastToldRef.current = told;
      }
      // A step can have several messages.
      const targets = [...frame.querySelectorAll('[aria-pressed="true"]')];
      const [target = null] = targets;
      centerWithin({ frame, target });
      showWithin({
        frame,
        targets,
        covered: headBottom * scaleOf(svg),
        fade: FADE,
      });
      // An opened page stays as it is.
      if (lastStepRef.current !== stepIndex && target !== null) {
        bringPageTo({ frame, target });
      }
      lastStepRef.current = stepIndex;
      keepHeads({ frame, svg });
    }
  }, [stepIndex, told]);

  return frameRef;
}
