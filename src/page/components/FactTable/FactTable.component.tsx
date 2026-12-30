import { Fragment } from "react";
import { lineKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { FactTableProps } from "./FactTable.types.ts";
import styles from "./FactTable.module.css";

/** Facts in rows, each named by its first cell. On a phone a row's cells stack, each under its column's name. */
export function FactTable({ columns, rows, item }: FactTableProps) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column} className={styles.cell} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, name, facts }) => (
          <tr
            key={id ?? name}
            // The page goes to it, and a keyboard goes on from there.
            {...(item?.name === (id ?? name) && {
              "data-sought": "",
              tabIndex: -1,
            })}
          >
            <th className={styles.cell} scope="row">
              <code>
                {lineKeys(name.split(/(?<=[_.])/)).map(({ key, item }) => (
                  <Fragment key={key}>
                    {item}
                    <wbr />
                  </Fragment>
                ))}
              </code>
            </th>
            {facts.map((fact, index) => (
              <td
                key={columns[index + 1]}
                className={styles.cell}
                data-column={columns[index + 1]}
              >
                <FormattedText>{fact}</FormattedText>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
