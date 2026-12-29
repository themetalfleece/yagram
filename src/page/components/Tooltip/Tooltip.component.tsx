import type { ReactNode } from "react";
import { useTooltip } from "./Tooltip.hooks.ts";
import styles from "./Tooltip.module.css";

export interface TooltipProps {
  /** What it says. A screen reader is told in another way. */
  text: string;
  /** The control it is about. */
  children: ReactNode;
}

/** Says more of a control while the pointer or the focus is on it. */
export function Tooltip({ text, children }: TooltipProps) {
  const { isShown, handleShow, handleHide } = useTooltip();

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only watches the control inside.
    <span
      className={styles.anchor}
      onPointerEnter={handleShow}
      onPointerLeave={handleHide}
      onFocus={handleShow}
      onBlur={handleHide}
    >
      {children}
      {isShown && (
        <span className={styles.tip} aria-hidden="true">
          <span className={styles.text}>{text}</span>
        </span>
      )}
    </span>
  );
}
