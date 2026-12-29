import { useAnswers } from "#page/answers.hooks.ts";
import { AnswerNote } from "./AnswerNote.component.tsx";
import type { AnswerNotesProps } from "./AnswerView.types.ts";

/** The answers added to a flow, or to the tour. */
export function AnswerNotes({ address }: AnswerNotesProps) {
  const { answers } = useAnswers();

  return answers
    .filter((answer) => answer.address === address)
    .map((answer) => <AnswerNote key={answer.id} answer={answer} />);
}
