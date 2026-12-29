import { clsx } from "clsx";
import { lineKeys } from "#page/model/keys.ts";
import { Arrow } from "../Drawing/Arrow.component.tsx";
import { usePress } from "../Drawing/Drawing.hooks.ts";
import { Halo, Letters } from "../Drawing/HaloText.component.tsx";
import { LOOP, LOOP_TEXT } from "./SequenceDrawing.data.ts";
import type { MessageProps } from "./SequenceDrawing.types.ts";
import styles from "./SequenceDrawing.module.css";

/** An arrow from one column to another under its text. Pressing it shows its step. */
export function Message({
  row: { step, isReply },
  between,
  isBusy,
  from,
  to,
  y,
  words,
  lines,
  onStep,
}: MessageProps) {
  const { handleClick, handleKeyDown } = usePress({
    id: String(step),
    onPick: (id) => onStep(Number(id)),
  });
  const isOwn = from === to;
  const line = y + (lines.length - 1) * 18 + 9;
  const path = isOwn
    ? `M${from} ${y - 10} H${from + LOOP - 26} V${line} H${from + 4}`
    : `M${from} ${line} H${to + (to > from ? -4 : 4)}`;
  const left = Math.min(from, to);
  const texts = lineKeys(lines).map(({ key, item }, index) => ({
    key,
    className: clsx(styles.text, isOwn && styles.own),
    x: isOwn ? from + LOOP_TEXT : (from + to) / 2,
    y: y + index * 18,
    text: `${item} `,
  }));

  return (
    // biome-ignore lint/a11y/useSemanticElements: a drawing holds no button element.
    <g
      className={clsx(styles.message, isBusy && styles.busy)}
      data-step={step}
      tabIndex={0}
      role="button"
      aria-pressed={isBusy}
      aria-label={`${words}, ${between}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <rect
        className={styles.target}
        x={left}
        y={y - 18}
        width={isOwn ? 200 : Math.abs(to - from)}
        height={line - y + 28}
        rx={8}
      />
      <Arrow path={path} isBusy={isBusy} isLater={isReply} />
      {/* A line stands so close under another that its halo would cover signs below those letters. */}
      {texts.map(({ key, ...text }) => (
        <Halo key={key} {...text} />
      ))}
      {texts.map(({ key, ...text }) => (
        <Letters key={key} {...text} />
      ))}
    </g>
  );
}
