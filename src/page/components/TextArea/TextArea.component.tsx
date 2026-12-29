import type { MapTextAreaProps } from "#page/components.types.ts";
import styles from "./TextArea.module.css";

/** The page's field of several lines, under its label. */
export function TextArea({ id, label, ...attributes }: MapTextAreaProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <textarea className={styles.input} id={id} {...attributes} />
    </div>
  );
}
