import { clsx } from "clsx";
import type { ZoneProps } from "./Drawing.types.ts";
import styles from "./Drawing.module.css";

/** A tinted ground behind the boxes that belong together. */
export function Zone({ box, isInner = false }: ZoneProps) {
  return (
    <rect
      className={clsx(styles.zone, isInner && styles.innerZone)}
      {...box}
      rx={isInner ? 18 : 26}
    />
  );
}
