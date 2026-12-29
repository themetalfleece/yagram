import { clsx } from "clsx";
import type { MapButtonProps } from "#page/components.types.ts";
import styles from "./Button.module.css";

/** The page's button, and its link that is drawn as one. */
export function Button({
  appearance = "primary",
  size = "md",
  className,
  ...attributes
}: MapButtonProps) {
  const look = clsx(styles.button, className);
  if ("href" in attributes) {
    return (
      <a
        {...attributes}
        className={look}
        data-appearance={appearance}
        data-size={size}
      />
    );
  }
  return (
    <button
      type="button"
      {...attributes}
      className={look}
      data-appearance={appearance}
      data-size={size}
    />
  );
}
