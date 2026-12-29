import { clsx } from "clsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import type { ReadyNoticeProps } from "./PromptBar.types.ts";
import styles from "./PromptBar.module.css";

/** Tells a reader who has gone on that their answer is there, wherever on the page they are. */
export function ReadyNotice({
  address,
  question,
  onOpen,
  onDismiss,
}: ReadyNoticeProps) {
  return (
    <div className={clsx(styles.notice, styles.ready)}>
      <svg className={styles.readyMark} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M7.5 12.5l3 3 6-7" />
      </svg>
      <span className={styles.readyText}>
        <strong>Your answer is ready</strong>
        <span className={styles.readyQuestion}>{plainText(question)}</span>
      </span>
      <a className={styles.readyAction} href={address} onClick={onOpen}>
        See it
      </a>
      <button
        id="dismiss-ready"
        type="button"
        className={styles.quiet}
        onClick={onDismiss}
      >
        Later
      </button>
    </div>
  );
}
