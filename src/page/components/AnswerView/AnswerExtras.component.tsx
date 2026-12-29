import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { AnswerPoints } from "./AnswerPoints.component.tsx";
import type { AnswerProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** Where the map tells more of an answer, and what it leaves open. */
export function AnswerExtras({ answer }: AnswerProps) {
  const { id, flows, unconfirmed = [], corrections = [], notes } = answer;

  return (
    <>
      {flows.length > 0 && (
        <ul id={`answer-${id}-flows`} className={styles.flows}>
          {flows.map(({ id: flow, title }) => (
            <li key={flow}>
              <a href={`#flow/${flow}`}>
                <FormattedText>{title}</FormattedText>
              </a>
            </li>
          ))}
        </ul>
      )}
      <AnswerPoints
        id={`answer-${id}-unconfirmed`}
        title="Not confirmed"
        points={unconfirmed}
      />
      <AnswerPoints
        id={`answer-${id}-corrections`}
        title="To correct in the map"
        points={corrections}
      />
      <AnswerPoints id={`answer-${id}-notes`} title="Left out" points={notes} />
    </>
  );
}
