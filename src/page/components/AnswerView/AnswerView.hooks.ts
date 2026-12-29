import { useEffect, useRef } from "react";
import { useAnswers } from "#page/answers.hooks.ts";
import { focusQuestion, focusView, isInClosed } from "#page/focus.ts";
import { coveredTop, showWithin } from "#page/scroll.ts";
import type { AnswerProps } from "./AnswerView.types.ts";

/** How much of the window may stand over an answer that has just come. */
const MOST_ABOVE = 0.5;

/** Goes on an answer, which takes the focus when the reader goes to it, and so is read out. */
export function useArrival({ answer }: AnswerProps) {
  const { arrivedRef } = useAnswers();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // In a view that is not shown it waits until the reader comes there.
    const isShown = ref.current !== null && !isInClosed(ref.current);
    if (isShown && arrivedRef.current === answer.id) {
      arrivedRef.current = undefined;
      ref.current?.focus({ preventScroll: true });
      // The text beside a drawing scrolls by itself, and a late step has moved it past its start.
      const frame = ref.current?.closest("[data-list]");
      showWithin({ frame, targets: ref.current ? [ref.current] : [] });
      // Read from its start. The page stays where that is in sight already, with room under it.
      const top = ref.current?.getBoundingClientRect().top ?? 0;
      if (top < coveredTop() || top > innerHeight * MOST_ABOVE) {
        ref.current?.scrollIntoView();
      }
    }
  });

  return ref;
}

/** Takes an answer off the page, and goes back to where it was asked when the page was its own. */
export function useClose({ id, at, address, askedAt }: AnswerProps["answer"]) {
  const { close } = useAnswers();

  return function handleClose() {
    if (address !== at) {
      location.hash = at ?? askedAt;
    }
    close(id);
    focusView();
  };
}

/** Has the next question follow up on an answer, and goes to where it is typed. */
export function useFollow({ id }: AnswerProps["answer"]) {
  const { setFollowed } = useAnswers();

  return function handleFollow() {
    setFollowed(id);
    focusQuestion();
  };
}
