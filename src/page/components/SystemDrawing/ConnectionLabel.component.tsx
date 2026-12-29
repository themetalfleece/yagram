import { clsx } from "clsx";
import { HaloText } from "../Drawing/HaloText.component.tsx";
import type { ConnectionLabelProps } from "./SystemDrawing.types.ts";
import styles from "./ConnectionLabel.module.css";

/** What an arrow carries, written beside it. */
export function ConnectionLabel({
  label,
  isBusy,
  isOut,
  isFaded,
}: ConnectionLabelProps) {
  if (label === undefined) {
    return null;
  }

  return (
    <HaloText
      className={clsx(
        styles.label,
        label.align === "start" && styles.fromStart,
        label.isOnTint === true && styles.onTint,
        isBusy && styles.busy,
        isFaded && styles.faded
      )}
      isOut={isOut}
      x={label.x}
      y={label.y}
      text={label.text.replaceAll("`", "")}
    />
  );
}
