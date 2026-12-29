import { lineKeys } from "#page/model/keys.ts";
import { LINE_HEIGHT } from "./Drawing.constants.ts";
import type { NodeRowsProps } from "./Drawing.types.ts";
import styles from "./Drawing.module.css";

/** What a box is made of, a line each, under a rule. */
export function NodeRows({ box: { x, width }, rows, top }: NodeRowsProps) {
  return (
    <>
      <path className={styles.lid} d={`M${x} ${top - 20}H${x + width}`} />
      {lineKeys(rows).map(({ key, item: row }, index) => (
        <text
          key={key}
          className={styles.row}
          x={x + 16}
          y={top + index * LINE_HEIGHT}
        >
          {`${row} `}
        </text>
      ))}
    </>
  );
}
