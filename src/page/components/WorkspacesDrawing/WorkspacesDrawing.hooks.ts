import { useEffect, useRef, useState } from "react";
import { bringWithin } from "#page/scroll.ts";

/** Which workspace is picked. `frameRef` goes on what the drawing scrolls in, to have it in sight. */
export function usePicked({
  first,
  isShown,
}: {
  first: string;
  isShown: boolean;
}) {
  const frameRef = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState(first);

  // biome-ignore lint/correctness/useExhaustiveDependencies: hidden, it has no width to scroll in.
  useEffect(() => {
    const frame = frameRef.current;
    if (frame !== null) {
      const boxes = [...frame.querySelectorAll<SVGElement>("[data-id]")];
      const targets = boxes.filter(({ dataset }) => dataset.id === picked);
      bringWithin({ frame, targets });
    }
  }, [picked, isShown]);

  return { frameRef, picked, setPicked };
}
