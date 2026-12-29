import { useAnswers } from "#page/answers.hooks.ts";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import type { AnswerProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** Which question an answer follows up on, with the way to it where it is on another page. */
export function AnswerFollows({ answer }: AnswerProps) {
  const { answers } = useAnswers();
  const followed = answers.find(({ id }) => id === answer.follows);
  if (followed === undefined) {
    return null;
  }

  const question = plainText(followed.question);
  return (
    <p id={`answer-${answer.id}-follows`} className={styles.follows}>
      <span>{"Follow-up to: "}</span>
      {followed.address === answer.address ? (
        <span>{question}</span>
      ) : (
        <a href={followed.address}>{question}</a>
      )}
    </p>
  );
}
