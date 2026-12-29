import type { RefObject } from "react";
import type { PageAnswer } from "#config/page-map.types.ts";
import type { PlacedAnswer } from "./model/asked-map.ts";

/** The answers of this visit, and what can be done with them. */
export interface AnswersState {
  /** Newest first, each with what follows up on it after it. */
  answers: PlacedAnswer[];
  /** Keeps an answer, and returns which it is. A change takes the place of the one with `changes`. */
  keep: (given: {
    answer: PageAnswer;
    askedAt: string;
    changes: string | undefined;
    /** The id of the answer that was asked on, which another one follows. */
    follows: string | undefined;
  }) => { id: string; address: string };
  close: (id: string) => void;
  /** The answer the next question follows up on. */
  followed: PlacedAnswer | undefined;
  setFollowed: (id: string | undefined) => void;
  /** Has an answer take the focus as soon as it shows, since the reader goes to it. */
  goTo: (id: string) => void;
  /** The id of the one the reader goes to, until it has the focus. */
  arrivedRef: RefObject<string | undefined>;
}
