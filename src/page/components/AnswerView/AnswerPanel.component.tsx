import { withKeys } from "#page/model/keys.ts";
import { CodeExcerpt } from "../CodeExcerpt/CodeExcerpt.component.tsx";
import { DiagramView } from "../DiagramView/DiagramView.component.tsx";
import { SteppedDrawing } from "../DiagramView/SteppedDrawing.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { AnswerTable } from "./AnswerTable.component.tsx";
import type { AnswerPanelProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** One point of an answer: its sentences, then the drawing, the table or the code that shows it. */
export function AnswerPanel({ id, panel, system }: AnswerPanelProps) {
  const { title, text, steps, diagram, table, code } = panel;

  return (
    <>
      {text !== undefined && (
        <p className={styles.text}>
          <FormattedText>{text}</FormattedText>
        </p>
      )}
      {steps.length > 0 && system !== undefined && (
        <SteppedDrawing id={id} drawing={system} steps={steps} isShown />
      )}
      {diagram !== undefined && (
        <DiagramView id={id} diagram={diagram} isShown />
      )}
      {table !== undefined && <AnswerTable title={title} table={table} />}
      {withKeys(code, ({ file, firstLine }) => `${file}:${firstLine}`).map(
        ({ key, item }) => (
          <CodeExcerpt key={key} excerpt={item} />
        )
      )}
    </>
  );
}
