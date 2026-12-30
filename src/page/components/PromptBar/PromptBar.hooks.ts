import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import type { Live, PageAnswer } from "#config/page-map.types.ts";
import { useAnswers } from "#page/answers.hooks.ts";
import { focusQuestion, focusView, QUESTION_ID } from "#page/focus.ts";
import { holdPage } from "#page/follow-changes.ts";
import type { PlacedAnswer } from "#page/model/asked-map.ts";
import { linesOf, sendQuestion } from "#page/model/live-requests.ts";
import { keepDraft, readDraft } from "./PromptBar.draft.ts";
import type { PromptBarProps } from "./PromptBar.types.ts";

/** What the server says while it answers, a line each. */
type LiveEvent = {
  progress?: string;
  /** What the agent does at the moment. There can be many in a second. */
  activity?: string;
  error?: string;
  answer?: PageAnswer;
  /** The map has changed since it was asked, so the page is to be loaded again. */
  isStale?: boolean;
};

function messageOf(error: unknown): string {
  // What `fetch` throws when it cannot reach the server or loses it, worded by each browser.
  if (error instanceof TypeError) {
    return "The connection to the server was lost. Check that yagram dev still runs, and try again.";
  }
  return error instanceof Error ? error.message : String(error);
}

/** The part of the map an address leads to, without its step. */
function placeOf(address: string): string | undefined {
  return address.split(":")[0];
}

/** Whether an element is where the question is typed, on one line or on several. */
function isField(
  element: Element | null
): element is HTMLInputElement | HTMLTextAreaElement {
  return (
    element?.id === QUESTION_ID &&
    (element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement)
  );
}

/** What was asked before an answer it follows up on, oldest first. */
function threadBefore({
  answer,
  answers,
}: {
  answer: PlacedAnswer;
  answers: PlacedAnswer[];
}): { question: string; conclusion: string }[] {
  const before = answers.find(({ id }) => id === answer.follows);
  if (before === undefined) {
    return [];
  }
  const { question, conclusion } = before;
  return [
    ...threadBefore({ answer: before, answers }),
    { question, conclusion },
  ];
}

/** Whether the reader is at work in a field, which an answer must not take from them. */
function isTypingElse(asked: string): boolean {
  const field = document.activeElement;
  const isQuestion = isField(field) && field.value === asked;
  return (
    field?.matches("input, textarea, [role=combobox]") === true && !isQuestion
  );
}

/** Waits for the answer, and passes on how far it is. */
async function answerTo({
  live,
  request,
  signal,
  onProgress,
  onActivity,
  onStale,
}: {
  live: Live;
  request: Record<string, unknown>;
  signal: AbortSignal;
  onProgress: (text: string) => void;
  onActivity: (text: string | undefined) => void;
  /** The map changed while the page waited, whether or not an answer came of it. */
  onStale: () => void;
}): Promise<PageAnswer> {
  const response = await sendQuestion({ live, request, signal });
  for await (const line of linesOf(response)) {
    const event: LiveEvent = JSON.parse(line);
    if (event.isStale === true) {
      onStale();
    }
    if (event.answer !== undefined) {
      return event.answer;
    }
    if (event.error !== undefined) {
      throw new Error(event.error);
    }
    if (event.progress !== undefined) {
      onProgress(event.progress);
    }
    // What it did before is over once it is further.
    onActivity(event.activity);
  }
  throw new Error("The server stopped before there was an answer.");
}

/** Has the agent answer what is typed, says how far it is, and shows the answer in its place. */
export function useQuestion({ live, address }: PromptBarProps) {
  const { answers, keep, goTo, followed, setFollowed } = useAnswers();
  const [kept] = useState(() => readDraft(live));
  const [question, setQuestion] = useState(kept.question);
  const [isLarge, setIsLarge] = useState(kept.isLarge === true);
  const [progress, setProgress] = useState<string>();
  const [activity, setActivity] = useState<string>();
  const [problem, setProblem] = useState(kept.problem);
  /** The answer, when the reader has gone elsewhere or writes something else meanwhile. */
  const [ready, setReady] = useState(kept.ready);
  /** Whether the map changed while the page waited, so it is to be loaded again. */
  const [isOutdated, setIsOutdated] = useState(false);
  /** The same, from when the server says so. */
  const isStaleRef = useRef(false);
  const stopRef = useRef<AbortController>(undefined);
  const leaveRef = useRef<() => void>(undefined);
  const isWaiting = progress !== undefined;
  const latest = useRef({ address, keep, goTo, question, followed });
  useEffect(() => {
    latest.current = { address, keep, goTo, question, followed };
  });
  useEffect(() => {
    holdPage(isWaiting);
    return () => holdPage(false);
  }, [isWaiting]);
  useEffect(() => {
    // Not before what the answer changed is on the page, since leaving it keeps just that.
    if (isOutdated) {
      location.reload();
    }
  }, [isOutdated]);
  useEffect(() => {
    const draft = {
      question,
      ready,
      follows: followed?.id,
      problem,
      isLarge,
      isTyping: false,
    };
    // Another map that takes the place of this one reads it before this one is left.
    keepDraft({ live, draft });

    // The page is loaded again whenever the map changes, also while the reader types.
    function handleLeave() {
      const isTyping = document.activeElement?.id === QUESTION_ID;
      const reads =
        document.activeElement?.getAttribute("data-answer") ?? undefined;
      keepDraft({ live, draft: { ...draft, isTyping, reads } });
    }

    leaveRef.current = handleLeave;
    addEventListener("pagehide", handleLeave);
    return () => removeEventListener("pagehide", handleLeave);
  }, [live, question, ready, followed, problem, isLarge]);
  useEffect(
    () => () => {
      // An app can show another of its pages without loading one.
      leaveRef.current?.();
      // No answer could come to this one then, and the agent would keep the next question waiting.
      stopRef.current?.abort();
    },
    []
  );
  useEffect(() => {
    const field = document.getElementById(QUESTION_ID);
    if (kept.isTyping && isField(field)) {
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    }
    // An answer that came just before the page was loaded again is still to be read out.
    const answers = document.querySelectorAll<HTMLElement>("[data-answer]");
    [...answers]
      .find((answer) => answer.getAttribute("data-answer") === kept.reads)
      ?.focus({ preventScroll: true });
  }, [kept]);
  useEffect(() => {
    setFollowed(kept.follows);
  }, [kept, setFollowed]);
  const here = placeOf(address);
  const lastPlace = useRef(here);
  useEffect(() => {
    // Who has come to the answer another way needs no link to it.
    if (lastPlace.current === here) {
      return;
    }
    lastPlace.current = here;
    setReady((waiting) =>
      waiting !== undefined && placeOf(waiting.address) === here
        ? undefined
        : waiting
    );
  }, [here]);

  function handleChange(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    setQuestion(event.currentTarget.value);
  }

  function handleStale() {
    isStaleRef.current = true;
  }

  async function handleAsk() {
    if (progress !== undefined || question.trim() === "") {
      return;
    }
    const stop = new AbortController();
    stopRef.current = stop;
    setProblem(undefined);
    setReady(undefined);
    setProgress(`Asking ${live.agent}, with your own account`);
    setActivity(undefined);
    const [newest] = answers
      .filter((answer) => answer.address === here)
      .toSorted((first, second) => Number(second.id) - Number(first.id));
    const current = followed ?? newest;
    const isOnAnother =
      current?.address !== here &&
      answers.some((answer) => answer.address === here && answer.at !== here);
    try {
      const answer = await answerTo({
        live,
        request: {
          question,
          // The server knows an answer's own way by that answer. Another's has steps it can't tell.
          at: isOnAnother ? "#" : address,
          current: current?.draft,
          thread: followed && threadBefore({ answer: followed, answers }),
        },
        signal: stop.signal,
        onProgress: setProgress,
        onActivity: setActivity,
        onStale: handleStale,
      });
      // Before the answer is there, since a changed one may leave the page it was on.
      const isStillHere = placeOf(latest.current.address) === here;
      const { id, address: shownAt } = latest.current.keep({
        answer,
        askedAt: address,
        changes: current?.id,
        follows: followed?.id,
      });
      setProgress(undefined);
      // What was typed meanwhile is the next question.
      if (latest.current.question === question) {
        setQuestion("");
        setIsLarge(false);
        // Nor does it take away the answer they chose to follow up on meanwhile.
        if (latest.current.followed?.id === followed?.id) {
          setFollowed(undefined);
        }
      }
      if (isStillHere && !isTypingElse(question)) {
        latest.current.goTo(id);
        // On its page already, the reader stays on the step they asked about.
        if (placeOf(shownAt) !== here) {
          location.hash = shownAt;
        }
      } else {
        const isAskedThere = placeOf(shownAt) === here;
        setReady({ id, address: isAskedThere ? address : shownAt });
      }
      setIsOutdated(isStaleRef.current);
    } catch (error) {
      setProgress(undefined);
      setProblem(stop.signal.aborted ? undefined : messageOf(error));
      setIsOutdated(isStaleRef.current);
    } finally {
      stopRef.current = undefined;
    }
  }

  function handlePress(event: MouseEvent) {
    // It takes the place of Stop, where the second click of a double click lands.
    if (event.detail <= 1) {
      void handleAsk();
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void handleAsk();
  }

  function handleStop(event: MouseEvent) {
    // It takes the place of Ask, where the second click of a double click lands.
    if (event.detail > 1) {
      return;
    }
    // The server tells at once of what changed meanwhile, and a page that is held hears nothing.
    holdPage(false);
    stopRef.current?.abort();
  }

  /** Changes how much room the question has, and stays in it. */
  function resize({
    isLarge: isLargeNext,
    question: text,
    caret = text.length,
  }: {
    isLarge: boolean;
    question: string;
    caret?: number;
  }) {
    flushSync(() => {
      setQuestion(text);
      setIsLarge(isLargeNext);
    });
    focusQuestion();
    const field = document.getElementById(QUESTION_ID);
    if (isField(field)) {
      field.setSelectionRange(caret, caret);
    }
  }

  function handleResize() {
    // A single line drops what separates the lines, and would run their words together.
    const text = isLarge ? question.replace(/\s*\n\s*/g, " ") : question;
    resize({ isLarge: !isLarge, question: text });
  }

  function handleKeyDown(event: KeyboardEvent) {
    // Enter that ends a word in an input method is not one of these.
    const isEnter = event.key === "Enter" && !event.nativeEvent.isComposing;
    const field = document.activeElement;
    if (!(isEnter && isField(field))) {
      return;
    }
    if (isLarge && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void handleAsk();
    }
    if (!isLarge && event.shiftKey) {
      event.preventDefault();
      const { selectionStart, selectionEnd } = field;
      const start = selectionStart ?? question.length;
      const end = selectionEnd ?? start;
      resize({
        isLarge: true,
        question: `${question.slice(0, start)}\n${question.slice(end)}`,
        caret: start + 1,
      });
    }
  }

  function handleUnfollow() {
    setFollowed(undefined);
    focusQuestion();
  }

  function handleDismiss() {
    setReady(undefined);
    focusView();
  }

  /** The question is in the field still, to be asked again. */
  function handleProblemRead() {
    setProblem(undefined);
    focusQuestion();
  }

  function handleReady() {
    if (ready !== undefined) {
      goTo(ready.id);
    }
    setReady(undefined);
  }

  const readyAnswer = answers.find(({ id }) => id === ready?.id);
  return {
    question,
    progress,
    activity,
    problem,
    // One that has been closed is nowhere to go to.
    ready: ready && readyAnswer && { ...ready, question: readyAnswer.question },
    followed,
    isLarge,
    handleChange,
    handlePress,
    handleSubmit,
    handleStop,
    handleReady,
    handleDismiss,
    handleProblemRead,
    handleResize,
    handleKeyDown,
    handleUnfollow,
  };
}
