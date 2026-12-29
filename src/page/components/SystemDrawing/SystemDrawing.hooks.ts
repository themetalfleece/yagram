import { useEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { NodeKind } from "#config/map.types.ts";
import type { PageStep } from "#config/page-map.types.ts";
import { bringBarUp, bringWithin, showSome } from "#page/scroll.ts";

/** What the details take beside a box, in pixels: their least width with a gap, and their height. */
const LEAST_ROOM = { width: 276, height: 340 };

/** Where the details of a box go beside it. */
export interface Place {
  isAtEnd: boolean;
  /** The width there, in pixels. */
  room: number;
  /** Whether they fit there. */
  hasRoom: boolean;
}

const NOWHERE: Place = { isAtEnd: true, room: 0, hasRoom: false };

/**
 * The wider side of a box, as it shows now: a drawing may be narrower than what it stands in, or
 * scrolled.
 */
function placeBeside({
  box,
  wrapper,
}: {
  box: Element | undefined;
  wrapper: Element | null;
}): Place {
  const inner = box?.getBoundingClientRect();
  const outer = wrapper?.getBoundingClientRect();
  if (inner === undefined || outer === undefined) {
    return NOWHERE;
  }
  const before = inner.left - outer.left;
  const after = outer.right - inner.right;
  const room = Math.max(before, after);
  return {
    isAtEnd: after >= before,
    room,
    hasRoom: room >= LEAST_ROOM.width && outer.height >= LEAST_ROOM.height,
  };
}

/** Which box of a drawing is told of, none at first. `wrapperRef` goes around both. */
export function useInspected({
  opensFor,
}: {
  /** What was picked is let go once this changes. */
  opensFor?: number | undefined;
} = {}) {
  const [last, setLast] = useState({
    id: "",
    opensFor,
    place: NOWHERE,
  });
  const picked = last.opensFor === opensFor ? last.id : "";
  const wrapperRef = useRef<HTMLDivElement>(null);
  /** The last press began on a box or in the details. */
  const pressedOwnRef = useRef(false);

  function boxOf(id: string): SVGElement | undefined {
    const boxes = wrapperRef.current?.querySelectorAll<SVGElement>("[data-id]");
    return [...(boxes ?? [])].find(({ dataset }) => dataset.id === id);
  }

  function setPicked(id: string) {
    const place = placeBeside({ box: boxOf(id), wrapper: wrapperRef.current });
    setLast({ id, opensFor, place });
  }

  /** Also closes what it opened, when the same box is pressed again. */
  function handlePick(id: string) {
    setPicked(id === picked ? "" : id);
  }

  /** The button that closed it goes with it, so the box gets the focus back. */
  function handleClose() {
    boxOf(picked)?.focus();
    setPicked("");
  }

  /**
   * Takes Tab from the box into its details, which come after the whole drawing on the page, and
   * out of them to where it was: back to the box, or on to what comes after it.
   */
  function moveThroughDetails(event: KeyboardEvent) {
    const box = boxOf(picked);
    const controls = [
      ...(wrapperRef.current?.querySelectorAll<HTMLElement>(
        "[data-details] :is(a[href], button, [tabindex='0'])"
      ) ?? []),
    ];
    const focused = document.activeElement;
    if (!event.shiftKey && focused === box && controls[0] !== undefined) {
      event.preventDefault();
      controls[0].focus();
    } else if (event.shiftKey && focused === controls[0]) {
      event.preventDefault();
      box?.focus();
    } else if (!event.shiftKey && focused === controls.at(-1)) {
      // The browser then goes on from the box. The details are gone by then: they come after the
      // drawing, so Tab would lead from its end into them again, and never out.
      box?.focus();
      flushSync(() => setPicked(""));
    }
  }

  /** Whether the details stand over a part of the drawing, which the keyboard still reaches. */
  function isUnderDetails(part: Element | null): boolean {
    const details =
      wrapperRef.current?.querySelector("[data-details]")?.firstElementChild;
    if (!details || !part || details.contains(part)) {
      return false;
    }
    const over = details.getBoundingClientRect();
    const under = part.getBoundingClientRect();
    return (
      under.left < over.right &&
      under.right > over.left &&
      under.top < over.bottom &&
      under.bottom > over.top
    );
  }

  /** Whether an event is on a box, which picks it, or in the details, which are being read. */
  function isOwn(event: Event): boolean {
    return event
      .composedPath()
      .some(
        (target) =>
          target instanceof Element &&
          target.matches("[data-id], [data-details]") &&
          wrapperRef.current?.contains(target) === true
      );
  }

  const handleOutside = useEffectEvent((event: Event) => {
    if (event.type === "pointerdown") {
      pressedOwnRef.current = isOwn(event);
      return;
    }
    if (event instanceof KeyboardEvent) {
      const isAway =
        event.type === "keyup" &&
        event.key === "Tab" &&
        (wrapperRef.current?.contains(document.activeElement) === false ||
          isUnderDetails(document.activeElement));
      if (isAway) {
        setPicked("");
      }
      if (event.type === "keydown" && event.key === "Escape") {
        handleClose();
      }
      if (event.type === "keydown" && event.key === "Tab") {
        moveThroughDetails(event);
      }
      return;
    }
    // Text selected in the details may end outside them, which clicks what is around both.
    if (!isOwn(event) && !pressedOwnRef.current) {
      setPicked("");
    }
    pressedOwnRef.current = false;
  });

  // Any press elsewhere closes the details, and so do Escape and the Tab that leaves the drawing or goes behind them.
  useEffect(() => {
    if (picked === "") {
      return;
    }
    function handleEvent(event: Event) {
      handleOutside(event);
    }
    const types = ["pointerdown", "click", "keydown", "keyup"];
    for (const type of types) {
      document.addEventListener(type, handleEvent);
    }
    return () => {
      for (const type of types) {
        document.removeEventListener(type, handleEvent);
      }
    };
  }, [picked]);

  useEffect(() => {
    if (picked !== "") {
      wrapperRef.current
        ?.querySelector("[data-details]")
        ?.firstElementChild?.scrollIntoView({ block: "nearest" });
    }
  }, [picked]);

  return { picked, place: last.place, wrapperRef, handlePick, handleClose };
}

/**
 * Where a drawing does not fit its frame, brings into the part that shows the step's boxes, and
 * those of the kinds it is narrowed to.
 */
export function useScrollToNodes({
  step,
  kinds,
  isShown,
}: {
  step: PageStep | undefined;
  kinds: NodeKind[];
  isShown: boolean;
}) {
  const frameRef = useRef<HTMLElement>(null);
  const lastWordsRef = useRef(step?.text);

  const scrollTo = useEffectEvent((selector: string) => {
    const frame = frameRef.current;
    if (frame !== null) {
      const targets = [...frame.querySelectorAll(selector)];
      bringWithin({ frame, targets });
    }
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new step, or the view coming back, is what moves the drawing.
  useEffect(() => {
    scrollTo("[data-busy], [data-id][data-change]");
    // With no box at work it would open on its corner, where a large one can be empty.
    const frame = frameRef.current;
    if (frame !== null && frame.querySelector("[data-busy]") === null) {
      showSome({ frame, selector: "[data-id]" });
    }
    // An opened page stays as it is.
    if (frame !== null && lastWordsRef.current !== step?.text) {
      const targets = [...frame.querySelectorAll("[data-busy]")];
      bringBarUp({ frame, targets });
    }
    lastWordsRef.current = step?.text;
  }, [step, isShown]);

  const narrowedTo = kinds.join(" ");
  useEffect(() => {
    if (narrowedTo !== "") {
      scrollTo("[data-id]:not([data-out])");
      // The key is under the drawing, which may have gone out of sight on the way there.
      frameRef.current?.scrollIntoView({ block: "nearest" });
    } else {
      scrollTo("[data-busy]");
    }
  }, [narrowedTo]);

  return frameRef;
}
