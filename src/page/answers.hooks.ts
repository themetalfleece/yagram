import { createContext, useContext, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Live, PageAnswer, PageMap } from "#config/page-map.types.ts";
import type { AnswersState } from "./answers.types.ts";
import {
  type AskedMap,
  type KeptAnswer,
  withAnswers,
} from "./model/asked-map.ts";

/** Of the server that runs, so one started later does not read what another version wrote. */
function storageKey({ token }: Live): string {
  return `yagram answers: ${token}`;
}

/** What this tab has from before the page was loaded again. */
function readStored(live: Live | undefined): KeptAnswer[] {
  if (live === undefined) {
    return [];
  }
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(live)) ?? "[]");
  } catch {
    return [];
  }
}

/** The highest number an answer had. One that was closed is never given to another. */
function readLast(live: Live | undefined): number {
  try {
    const stored = live && sessionStorage.getItem(`${storageKey(live)} last`);
    return Number(stored ?? 0);
  } catch {
    return 0;
  }
}

/**
 * The answers to what the reader asked. They last as long as the tab: nothing is written beside the
 * map. A page that is loaded again, as it is when the map changes, still has them.
 */
export function useAnswersState(map: PageMap): {
  asked: AskedMap;
  state: AnswersState;
} {
  const { live } = map;
  const [answers, setAnswers] = useState(() => readStored(live));
  const [followedId, setFollowed] = useState<string>();
  const arrivedRef = useRef<string>(undefined);
  const [firstLast] = useState(() => readLast(live));
  const lastRef = useRef(firstLast);
  const asked = useMemo(() => withAnswers({ map, answers }), [map, answers]);

  /** Shows them at once, so an address that leads to one can be opened next. */
  function update(next: KeptAnswer[]) {
    flushSync(() => setAnswers(next));
    try {
      if (live !== undefined) {
        sessionStorage.setItem(storageKey(live), JSON.stringify(next));
        sessionStorage.setItem(
          `${storageKey(live)} last`,
          String(lastRef.current)
        );
      }
    } catch {
      // A browser that keeps nothing has them until the page is loaded again.
    }
  }

  function keep({
    answer,
    askedAt,
    changes,
    follows,
  }: {
    answer: PageAnswer;
    askedAt: string;
    changes: string | undefined;
    follows: string | undefined;
  }) {
    const changed = answers.find(({ id }) => id === changes);
    const isChange = answer.isChange === true && changed !== undefined;
    if (!isChange) {
      const ids = answers.map(({ id }) => Number(id));
      lastRef.current = Math.max(lastRef.current, ...ids) + 1;
    }
    // The answer it was to follow may have been closed while the agent worked.
    const isFollowedThere = answers.some(({ id }) => id === follows);
    const kept: KeptAnswer = isChange
      ? {
          ...answer,
          id: changed.id,
          askedAt: changed.askedAt,
          follows: changed.follows,
        }
      : {
          ...answer,
          id: String(lastRef.current),
          askedAt,
          follows: isFollowedThere ? follows : undefined,
        };
    const next = isChange
      ? answers.map((each) => (each.id === kept.id ? kept : each))
      : [kept, ...answers];
    update(next);
    const placed = withAnswers({ map, answers: next }).answers.find(
      ({ id }) => id === kept.id
    );
    return { id: kept.id, address: placed?.address ?? askedAt };
  }

  function close(id: string) {
    const closed = answers.find((answer) => answer.id === id);
    lastRef.current = Math.max(lastRef.current, Number(id));
    if (followedId === id) {
      setFollowed(undefined);
    }
    update(
      answers
        .filter((answer) => answer !== closed)
        // What followed up on it follows what it followed itself.
        .map((answer) =>
          answer.follows === id
            ? { ...answer, follows: closed?.follows }
            : answer
        )
    );
  }

  function goTo(id: string) {
    arrivedRef.current = id;
    // One that shows already is drawn again, and so sees that it is meant.
    flushSync(() => setAnswers([...answers]));
  }

  return {
    asked,
    state: {
      answers: asked.answers,
      keep,
      close,
      followed: asked.answers.find(({ id }) => id === followedId),
      setFollowed,
      goTo,
      arrivedRef,
    },
  };
}

export const AnswersContext = createContext<AnswersState>({
  answers: [],
  keep: () => ({ id: "", address: "#" }),
  close: () => undefined,
  followed: undefined,
  setFollowed: () => undefined,
  goTo: () => undefined,
  arrivedRef: { current: undefined },
});

export function useAnswers(): AnswersState {
  return useContext(AnswersContext);
}
