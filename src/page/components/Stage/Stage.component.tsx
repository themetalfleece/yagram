import { clsx } from "clsx";
import type { StageProps } from "./Stage.types.ts";
import styles from "./Stage.module.css";

/** A drawing and what is read with it, side by side where the window has the width. */
export function Stage({
  bar,
  drawing,
  children,
  isTextFirst = false,
  isFitted = false,
}: StageProps) {
  const text = (
    <div className={styles.list} data-list="">
      {children}
    </div>
  );

  return (
    <div
      data-stage=""
      data-fitted={isFitted ? "" : undefined}
      className={clsx(
        styles.stage,
        isFitted && styles.fitted,
        isTextFirst && styles.textFirst
      )}
    >
      {bar !== undefined && (
        <div className={styles.bar} data-covers="">
          {bar}
        </div>
      )}
      {isTextFirst && text}
      <div className={styles.drawing}>{drawing}</div>
      {!isTextFirst && text}
    </div>
  );
}
