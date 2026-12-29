import { useComponents } from "#page/components.hooks.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { AnswerExtras } from "./AnswerExtras.component.tsx";
import { AnswerSummary } from "./AnswerSummary.component.tsx";
import { useArrival } from "./AnswerView.hooks.ts";
import type { AnswerProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** An answer beside the drawing it is added to, short enough to leave its steps in sight. */
export function AnswerNote({ answer }: AnswerProps) {
  const { Surface } = useComponents();
  const ref = useArrival({ answer });
  const { flows, panels, unconfirmed = [], corrections = [], notes } = answer;
  const hasExtras = [flows, unconfirmed, corrections, notes].some(
    ({ length }) => length > 0
  );

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={styles.note}
      data-answer={answer.id}
    >
      <Surface className={styles.card}>
        <h3 className={styles.question}>
          <FormattedText>{answer.question}</FormattedText>
        </h3>
        <AnswerSummary answer={answer}>
          {/* The drawing plays its steps, and has no place for what is said beside them. */}
          {panels.map(({ title, text }) => (
            <div key={title}>
              <h4 className={styles.pointsTitle}>
                <FormattedText>{title}</FormattedText>
              </h4>
              {text !== undefined && (
                <p className={styles.text}>
                  <FormattedText>{text}</FormattedText>
                </p>
              )}
            </div>
          ))}
          {hasExtras && (
            <details className={styles.more}>
              <summary>More about this answer</summary>
              <AnswerExtras answer={answer} />
            </details>
          )}
        </AnswerSummary>
      </Surface>
    </div>
  );
}
