import { useEffect, useRef } from "react";
import { usePickedItem } from "#page/picked-item.hooks.ts";
import { bringWithin } from "#page/scroll.ts";

/** Which workspace is picked. `frameRef` goes on what the drawing scrolls in, to have it in sight. */
export function usePicked({
  isShown,
  ...given
}: Parameters<typeof usePickedItem>[0] & { isShown: boolean }) {
  const frameRef = useRef<HTMLElement>(null);
  const { picked, pick } = usePickedItem(given);

  // biome-ignore lint/correctness/useExhaustiveDependencies: hidden, it has no width to scroll in.
  useEffect(() => {
    const frame = frameRef.current;
    if (frame !== null) {
      const boxes = [...frame.querySelectorAll<SVGElement>("[data-id]")];
      const targets = boxes.filter(({ dataset }) => dataset.id === picked);
      bringWithin({ frame, targets });
    }
  }, [picked, isShown]);

  return { frameRef, picked, pick };
}
