import { useId } from "react";
import { clsx } from "clsx";
import type { BandProps } from "./Band.types.ts";
import styles from "./Band.module.css";

/** A part of the page, as wide as the window, under its own heading. */
export function Band({
  title,
  isTinted = false,
  isHidden = false,
  isFitted = false,
  aside,
  children,
}: BandProps) {
  const titleId = useId();

  return (
    <section
      data-yagram-part
      // Not `hidden`: paper has every part, and a reset such as Tailwind's hides those there too.
      data-closed={isHidden || undefined}
      className={clsx(
        styles.band,
        isTinted && styles.tinted,
        isFitted && styles.fitted
      )}
      aria-labelledby={titleId}
    >
      <div className={styles.head}>
        <h2 className={styles.title} id={titleId}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
