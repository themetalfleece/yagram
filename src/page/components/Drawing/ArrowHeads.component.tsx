import {
  ARROW_HEAD_ID,
  BUSY_ARROW_HEAD_ID,
  CHANGED_ARROW_HEAD_IDS,
} from "./Drawing.constants.ts";
import styles from "./Drawing.module.css";

/**
 * The arrow heads of both drawings. Rendered once, apart from them, since a marker inside a hidden
 * view draws nothing.
 */
export function ArrowHeads() {
  return (
    <svg className={styles.arrowHeads} width="0" height="0" aria-hidden="true">
      <defs>
        <marker
          id={ARROW_HEAD_ID}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="8"
          markerHeight="8"
          orient="auto"
        >
          <path className={styles.head} d="M0 0L10 5L0 10z" />
        </marker>
        <marker
          id={BUSY_ARROW_HEAD_ID}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto"
        >
          <path className={styles.busyHead} d="M0 0L10 5L0 10z" />
        </marker>
        {Object.entries(CHANGED_ARROW_HEAD_IDS).map(([change, id]) => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="4"
            markerHeight="4"
            orient="auto"
          >
            <path
              className={styles.changedHead}
              data-change={change}
              d="M0 0L10 5L0 10z"
            />
          </marker>
        ))}
      </defs>
    </svg>
  );
}
