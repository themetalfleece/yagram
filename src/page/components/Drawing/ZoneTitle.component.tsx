import { clsx } from "clsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import type { ZoneProps } from "./Drawing.types.ts";
import { HaloText } from "./HaloText.component.tsx";
import styles from "./Drawing.module.css";

/** What a zone is called, drawn after the arrows so none covers it. */
export function ZoneTitle({ title, box, isInner = false }: ZoneProps) {
  return (
    <HaloText
      className={clsx(styles.zoneTitle, isInner && styles.innerTitle)}
      x={box.x + (isInner ? 16 : 22)}
      y={box.y + (isInner ? 24 : 28)}
      text={plainText(title)}
    />
  );
}
