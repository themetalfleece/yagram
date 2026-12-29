import { lineKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { AnswerPointsProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** What an answer says beside its conclusion, a sentence each. */
export function AnswerPoints({ id, title, points }: AnswerPointsProps) {
  if (points.length === 0) {
    return null;
  }

  return (
    <div>
      <h3 className={styles.pointsTitle}>{title}</h3>
      <ul id={id} className={styles.points}>
        {lineKeys(points).map(({ key, item: point }) => (
          <li key={key}>
            <FormattedText>{point}</FormattedText>
          </li>
        ))}
      </ul>
    </div>
  );
}
