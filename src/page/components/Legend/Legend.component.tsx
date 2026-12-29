import { clsx } from "clsx";
import type { LegendProps } from "./Legend.types.ts";
import styles from "./Legend.module.css";

/** What the looks of a drawing's boxes say. */
export function Legend({ busy, used, isShown, children }: LegendProps) {
  const unseen = !isShown && styles.unseen;

  return (
    <div className={styles.legend}>
      <span className={clsx(styles.key, unseen)}>{busy}</span>
      <span className={clsx(styles.key, styles.used, unseen)}>{used}</span>
      {children}
    </div>
  );
}
