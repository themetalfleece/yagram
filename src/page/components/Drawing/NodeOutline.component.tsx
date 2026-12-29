import { STORE_LID } from "./Drawing.constants.ts";
import type { NodeOutlineProps } from "./Drawing.types.ts";
import styles from "./Drawing.module.css";

/** How far the lid of a store bends. */
const LID = STORE_LID / 2;

/** The outline of a box, which says what kind of thing it is. */
export function NodeOutline({ box, shape }: NodeOutlineProps) {
  const { x, y, width, height } = box;
  const [right, bottom] = [x + width, y + height];
  if (shape === "decision") {
    const [middle, half] = [x + width / 2, y + height / 2];
    return (
      <path
        className={styles.shape}
        d={`M${middle} ${y}L${right} ${half}L${middle} ${bottom}L${x} ${half}Z`}
      />
    );
  }
  if (shape === "store") {
    const lid = `A${width / 2} ${LID} 0 0 1 ${right} ${y + LID}`;
    return (
      <>
        <path
          className={styles.shape}
          d={`M${x} ${y + LID}${lid}V${bottom - LID}A${width / 2} ${LID} 0 0 1 ${x} ${bottom - LID}Z`}
        />
        <path
          className={styles.lid}
          d={`M${x} ${y + LID}A${width / 2} ${LID} 0 0 0 ${right} ${y + LID}`}
        />
      </>
    );
  }
  const isPill = shape === "round" || shape === "start" || shape === "end";
  return (
    <>
      <rect
        className={styles.shape}
        x={x}
        y={y}
        width={width}
        height={height}
        rx={isPill ? Math.min(height / 2, 28) : 14}
      />
      {shape === "end" && (
        <rect
          className={styles.lid}
          x={x + 5}
          y={y + 5}
          width={width - 10}
          height={height - 10}
          rx={Math.min(height / 2, 28) - 5}
        />
      )}
    </>
  );
}
