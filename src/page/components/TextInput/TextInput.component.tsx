import type { MapTextInputProps } from "#page/components.types.ts";
import styles from "./TextInput.module.css";

/** The page's field, under its label. */
export function TextInput({ id, label, ...attributes }: MapTextInputProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input className={styles.input} id={id} {...attributes} />
    </div>
  );
}
