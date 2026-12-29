import { clsx } from "clsx";
import type { MapSurfaceProps } from "#page/components.types.ts";
import styles from "./Surface.module.css";

/** The page's card. */
export function Surface({ children, className }: MapSurfaceProps) {
  return <div className={clsx(styles.surface, className)}>{children}</div>;
}
