import { clsx } from "clsx";
import type { ArrowProps } from "./Drawing.types.ts";
import styles from "./Drawing.module.css";

/** An arrow between two boxes. A busy one moves. */
export function Arrow({
  path,
  isBusy,
  isUsed = false,
  isOut = false,
  isLater = false,
  change,
}: ArrowProps) {
  return (
    <path
      className={clsx(
        styles.arrow,
        isLater && styles.later,
        isUsed && styles.usedArrow,
        isBusy && styles.busyArrow
      )}
      data-arrow=""
      data-change={change}
      data-out={isOut ? "" : undefined}
      d={path}
    />
  );
}
