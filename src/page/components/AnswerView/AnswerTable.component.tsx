import { lineKeys, withKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import type { AnswerTableProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** A comparison in rows, each named by its first cell. */
export function AnswerTable({
  title,
  table: { columns, rows },
}: AnswerTableProps) {
  return (
    <section
      data-yagram-part
      className={styles.scroll}
      aria-label={`Table: ${plainText(title)}`}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a wide table scrolls, also by keyboard.
      tabIndex={0}
    >
      <table className={styles.table}>
        <thead>
          <tr>
            {lineKeys(columns).map(({ key, item: column }) =>
              // The corner over the names of the rows may be empty, and heads nothing then.
              column === "" ? (
                <td key={key} />
              ) : (
                <th key={key} scope="col">
                  <FormattedText>{column}</FormattedText>
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody>
          {withKeys(rows, ([name = ""]) => name).map(
            ({ key, item: [name = "", ...cells] }) => (
              <tr key={key}>
                <th scope="row" data-column={plainText(columns[0] ?? "")}>
                  <FormattedText>{name}</FormattedText>
                </th>
                {lineKeys(cells).map(({ key: cellKey, item: cell }, index) => (
                  <td
                    key={cellKey}
                    data-column={plainText(columns[index + 1] ?? "")}
                  >
                    <FormattedText>{cell}</FormattedText>
                  </td>
                ))}
              </tr>
            )
          )}
        </tbody>
      </table>
    </section>
  );
}
