import { createPortal } from "react-dom";
import { clsx } from "clsx";
import { useComponents } from "#page/components.hooks.ts";
import { QUESTION_ID } from "#page/focus.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import { Tooltip } from "../Tooltip/Tooltip.component.tsx";
import { useQuestion } from "./PromptBar.hooks.ts";
import type { PromptBarProps } from "./PromptBar.types.ts";
import { ReadyNotice } from "./ReadyNotice.component.tsx";
import { ResizeIcon } from "./ResizeIcon.component.tsx";
import styles from "./PromptBar.module.css";

/** Where to ask, over every page. The answer is added to the page it is about, or gets its own. */
export function PromptBar({ live, address }: PromptBarProps) {
  const { Button, TextArea, TextInput } = useComponents();
  const {
    question,
    progress,
    activity,
    problem,
    ready,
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
  } = useQuestion({ live, address });
  const isAsking = progress !== undefined;

  if (live.agent === undefined) {
    return (
      <p className={styles.hint} id="no-agent">
        <FormattedText>
          To ask questions here, install `claude` or `codex`, or name another
          agent with `yagram dev --agent`.
        </FormattedText>
      </p>
    );
  }

  const field = {
    id: QUESTION_ID,
    label:
      followed === undefined
        ? "Ask about the system"
        : "Ask a follow-up question",
    placeholder:
      followed === undefined
        ? "Ask anything: why, what if, what would it take"
        : "Ask about this answer",
    value: question,
    onChange: handleChange,
  };
  const resizeLabel = isLarge ? "Use a single line" : "Use a larger field";
  return (
    <form
      className={clsx(styles.bar, isLarge && styles.large)}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      {followed !== undefined && (
        <div className={styles.followed} id="followed">
          <p>{`Follow-up to: ${plainText(followed.question)}`}</p>
          <Button
            id="unfollow"
            type="button"
            appearance="secondary"
            size="sm"
            onClick={handleUnfollow}
          >
            Cancel
          </Button>
        </div>
      )}
      <div className={styles.row}>
        <div className={styles.field}>
          {isLarge ? (
            <TextArea {...field} rows={5} />
          ) : (
            <TextInput {...field} type="text" autoComplete="off" />
          )}
        </div>
        <Tooltip text={resizeLabel}>
          <Button
            id="resize-question"
            type="button"
            appearance="secondary"
            className={styles.resize}
            onClick={handleResize}
          >
            <ResizeIcon isLarge={isLarge} />
            <span className={styles.unseen}>{resizeLabel}</span>
          </Button>
        </Tooltip>
        {isAsking && (
          <Tooltip text={`${progress}.`}>
            <button id="progress" type="button" className={styles.working}>
              <span className={styles.spinner} />
              <span className={styles.unseen}>Working on your answer</span>
            </button>
          </Tooltip>
        )}
        {isAsking ? (
          <Button
            id="stop"
            type="button"
            appearance="secondary"
            onClick={handleStop}
          >
            Stop
          </Button>
        ) : (
          <Button
            id="ask"
            type="button"
            aria-disabled={question.trim() === ""}
            onClick={handlePress}
          >
            Ask
          </Button>
        )}
      </div>
      {isAsking && (
        // Told to a screen reader below, but for what changes too often to be read out.
        <p className={styles.doing} id="activity" aria-hidden="true">
          {activity ?? progress}
        </p>
      )}
      {isLarge && (
        <p className={styles.keys}>
          Enter starts a new line. Ctrl or ⌘ with Enter asks.
        </p>
      )}
      {
        // Outside the header, whose colors a theme may set for itself.
        createPortal(
          <div data-yagram="">
            <div role="status">
              {isAsking && <p className={styles.unseen}>{`${progress}.`}</p>}
              {ready !== undefined && (
                <ReadyNotice
                  address={ready.address}
                  question={ready.question}
                  onOpen={handleReady}
                  onDismiss={handleDismiss}
                />
              )}
            </div>
            {problem !== undefined && (
              <div className={clsx(styles.notice, styles.problem)}>
                <p className={styles.problemText} role="alert">
                  {problem}
                </p>
                <button
                  id="dismiss-problem"
                  type="button"
                  className={styles.quiet}
                  onClick={handleProblemRead}
                >
                  Close
                </button>
              </div>
            )}
          </div>,
          document.body
        )
      }
    </form>
  );
}
