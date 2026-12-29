import type { NodeKind } from "#config/map.types.ts";
import type { KindIconProps } from "./Drawing.types.ts";
import styles from "./Drawing.module.css";

/** Lines on a field of 16 by 16. */
const PATHS: Record<NodeKind, string> = {
  person:
    "M8 7.5a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5M2.5 14a5.5 5.5 0 0 1 11 0",
  browser: "M1.5 2.5h13v9h-13zM5.5 14.5h5M8 11.5v3",
  app: "M1.5 2.5h13v11h-13zM1.5 6h13M4 4.25h.01M6.25 4.25h.01",
  worker:
    "M8 10.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4",
  database:
    "M2.5 4c0-3 11-3 11 0s-11 3-11 0v8c0 3 11 3 11 0V4M2.5 8c0 3 11 3 11 0",
  queue: "M1.5 4.5h3.5v7H1.5zM6.25 4.5h3.5v7h-3.5zM11 4.5h3.5v7H11z",
  files: "M1.5 13.5v-11H6l1.75 2h6.75v9z",
  service:
    "M4.25 13a3 3 0 0 1-.4-5.97 4.25 4.25 0 0 1 8.2-.6A3.3 3.3 0 0 1 11.75 13z",
};

/** A small picture of what a box is. The words beside it, or on its box, say the same. */
export function KindIcon({ kind }: KindIconProps) {
  return <path className={styles.icon} d={PATHS[kind]} />;
}
