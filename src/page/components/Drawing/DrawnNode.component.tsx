import { clsx } from "clsx";
import { lineKeys } from "#page/model/keys.ts";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import { changeStart } from "./Drawing.changes.ts";
import {
  CHANGE_WORDS,
  KIND_WORDS,
  LINE_HEIGHT,
  ROWS_TOP,
  STORE_LID,
} from "./Drawing.constants.ts";
import { usePress } from "./Drawing.hooks.ts";
import type { DrawnNodeProps } from "./Drawing.types.ts";
import { KindBadge } from "./KindBadge.component.tsx";
import { NodeOutline } from "./NodeOutline.component.tsx";
import { NodeRows } from "./NodeRows.component.tsx";
import styles from "./Drawing.module.css";

/** A box that can be pressed. A drawing holds no real button, so it answers Enter and Space itself. */
export function DrawnNode({
  id,
  drawn,
  isPicked,
  isBusy,
  isUsed = false,
  isOut = false,
  change,
  isChangeAtEnd = false,
  isSought = false,
  onPick,
}: DrawnNodeProps) {
  const { shape = "box", kind } = drawn;
  // A drawing has one kind of letter, so what stands in backticks loses them, as on an arrow.
  const title = plainText(drawn.title);
  const summary = drawn.summary.map(plainText);
  const rows = (drawn.rows ?? []).map(plainText);
  const { x, y, width, height } = drawn.box;
  const center = x + width / 2;
  const { handleClick, handleKeyDown } = usePress({ id, onPick });
  const word = change === undefined ? undefined : CHANGE_WORDS[change];
  const kindWord = kind === undefined ? undefined : KIND_WORDS[kind];
  // The text of a store stands under its lid.
  const lid = shape === "store" ? STORE_LID : 0;
  const top =
    rows.length > 0
      ? y + lid + 25
      : y + height / 2 - (summary.length * LINE_HEIGHT) / 2 + 4 + lid / 2;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a drawing holds no button element.
    <g
      className={clsx(
        styles.node,
        isUsed && styles.used,
        isBusy && styles.busy,
        isPicked && styles.picked
      )}
      data-id={id}
      data-sought={isSought ? "" : undefined}
      data-busy={isBusy ? "" : undefined}
      data-change={change}
      data-out={isOut ? "" : undefined}
      tabIndex={0}
      role="button"
      aria-pressed={isPicked}
      aria-label={[title, ...summary, ...rows, word, kindWord]
        .filter(Boolean)
        .join(" ")}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <NodeOutline box={drawn.box} shape={shape} />
      {kind !== undefined && <KindBadge box={drawn.box} kind={kind} />}
      <text className={styles.title} x={center} y={top}>
        {title}
      </text>{" "}
      {lineKeys(summary).map(({ key, item: line }, index) => (
        <text
          key={key}
          className={styles.summary}
          x={center}
          y={top + 20 + index * LINE_HEIGHT}
        >
          {`${line} `}
        </text>
      ))}
      {rows.length > 0 && (
        <NodeRows
          box={drawn.box}
          rows={rows}
          top={y + lid + ROWS_TOP + summary.length * LINE_HEIGHT}
        />
      )}
      {word !== undefined && (
        <text
          className={clsx(styles.change, isChangeAtEnd && styles.changeAtEnd)}
          x={isChangeAtEnd ? x + width - 12 : changeStart({ x, kind })}
          y={y - 7}
        >
          {word}
        </text>
      )}
    </g>
  );
}
