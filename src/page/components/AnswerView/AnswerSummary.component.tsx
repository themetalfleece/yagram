import { useComponents } from "#page/components.hooks.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { AnswerFollows } from "./AnswerFollows.component.tsx";
import { AnswerPoints } from "./AnswerPoints.component.tsx";
import { useClose, useFollow } from "./AnswerView.hooks.ts";
import type { AnswerSummaryProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** What an answer comes to, then what goes with it, and the way to close it. */
export function AnswerSummary({ answer, children }: AnswerSummaryProps) {
  const { Button } = useComponents();
  const handleClose = useClose(answer);
  const handleFollow = useFollow(answer);
  const { id, conclusion, problems } = answer;

  return (
    <>
      <AnswerFollows answer={answer} />
      <p id={`answer-${id}-conclusion`} className={styles.conclusion}>
        <FormattedText>{conclusion}</FormattedText>
      </p>
      {children}
      <AnswerPoints
        id={`answer-${id}-problems`}
        title="Differs from the code"
        points={problems}
      />
      <div className={styles.actions}>
        <Button id={`follow-answer-${id}`} size="sm" onClick={handleFollow}>
          Ask a follow-up
        </Button>
        <Button
          id={`close-answer-${id}`}
          appearance="secondary"
          size="sm"
          onClick={handleClose}
        >
          Close this answer
        </Button>
      </div>
    </>
  );
}
