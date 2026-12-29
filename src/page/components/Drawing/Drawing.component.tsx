import type { CSSProperties } from "react";
import { clsx } from "clsx";
import { watchEdges } from "./Drawing.edges.ts";
import type { DrawingProps } from "./Drawing.types.ts";
import styles from "./Drawing.module.css";

/** A drawing that scrolls sideways where the screen is narrower than its least width. */
export function Drawing({
  id,
  title,
  label,
  size,
  frameRef,
  dims,
  isTall = false,
  isBuilding = false,
  children,
}: DrawingProps) {
  /** For the stylesheet, which works the least and largest sizes out of them. */
  const style: CSSProperties & Record<`--${string}`, number> = {
    "--width": size.width,
    "--height": size.height,
  };

  return (
    <section
      data-yagram-part
      className={styles.frame}
      aria-label={title}
      ref={frameRef}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: no element groups the boxes of a drawing. */}
      <svg
        id={id}
        ref={watchEdges}
        className={clsx(
          styles.drawing,
          isTall && styles.tall,
          isBuilding && styles.building,
          dims === "unused" && styles.dimsUnused,
          dims === "unrelated" && styles.dimsUnrelated
        )}
        style={style}
        preserveAspectRatio="xMidYMin"
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="group"
        aria-label={label}
      >
        {children}
      </svg>
    </section>
  );
}
