import type { KindBadgeProps } from "./Drawing.types.ts";
import { KindIcon } from "./KindIcon.component.tsx";
import styles from "./Drawing.module.css";

/** What a box is, on its corner, where few arrows end and no text is. */
export function KindBadge({ box: { x, y }, kind }: KindBadgeProps) {
  return (
    <g transform={`translate(${x + 11} ${y - 4})`}>
      <circle className={styles.badge} r={13} />
      <g transform="translate(-8 -8)">
        <KindIcon kind={kind} />
      </g>
    </g>
  );
}
