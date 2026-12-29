import { lineKeys, withKeys } from "#page/model/keys.ts";
import { Drawing } from "../Drawing/Drawing.component.tsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import { Message } from "./Message.component.tsx";
import {
  betweenOf,
  columnFor,
  HEAD,
  placeRows,
} from "./SequenceDrawing.data.ts";
import { useShownStep } from "./SequenceDrawing.hooks.ts";
import type { SequenceDrawingProps } from "./SequenceDrawing.types.ts";
import styles from "./SequenceDrawing.module.css";

/** Who tells whom what, from top to bottom, a column for each. */
export function SequenceDrawing({
  id,
  label,
  actors,
  rows,
  stepIndex,
  onStep,
}: SequenceDrawingProps) {
  const most = Math.max(0, ...actors.map(({ summary }) => summary.length));
  const headHeight = 40 + most * HEAD.lineHeight;
  const headBottom = HEAD.top + headHeight;
  const frameRef = useShownStep({
    stepIndex,
    headBottom,
    told: rows.map(({ text }) => text).join("\n"),
  });
  const column = columnFor(actors);
  const headWidth = column - HEAD.gap;
  const { placed, bottom, right } = placeRows({
    column,
    ids: actors.map((actor) => actor.id),
    rows,
    top: headBottom + 14,
  });
  // The last one's own work is told to the right of it, where no column follows.
  const width = Math.max(Math.max(actors.length, 2) * column, right);

  return (
    <Drawing
      id={id}
      title={`Sequence: ${label}`}
      label={label}
      size={{ width, height: bottom }}
      frameRef={frameRef}
      isTall
    >
      {actors.map(({ id: actorId }, index) => {
        const center = (index + 0.5) * column;
        return (
          <g key={actorId} className={styles.actor} data-actor={actorId}>
            <line x1={center} y1={headBottom} x2={center} y2={bottom} />
          </g>
        );
      })}
      {withKeys(
        placed,
        ({ row }) => `${row.step} ${row.from} ${row.to} ${row.text}`
      ).map(({ key, item: { row, ...place } }) => (
        <Message
          key={key}
          {...place}
          row={row}
          between={betweenOf({ row, actors })}
          isBusy={row.step === stepIndex}
          onStep={onStep}
        />
      ))}
      {/* Over the messages, which pass under them where the sequence scrolls. */}
      <g className={styles.heads} data-covers="">
        <rect className={styles.ground} width={width} height={headBottom + 6} />
        {actors.map(({ id: actorId, title, summary }, index) => {
          const center = (index + 0.5) * column;
          return (
            <g key={actorId} className={styles.actor}>
              <rect
                x={center - headWidth / 2}
                y={HEAD.top}
                width={headWidth}
                height={headHeight}
                rx={14}
              />
              <text className={styles.title} x={center} y={HEAD.top + 26}>
                {plainText(title)}
              </text>
              {lineKeys(summary).map(({ key, item: line }, lineIndex) => (
                <text
                  key={key}
                  className={styles.summary}
                  x={center}
                  y={HEAD.top + 46 + lineIndex * HEAD.lineHeight}
                >
                  {plainText(line)}
                </text>
              ))}
            </g>
          );
        })}
      </g>
    </Drawing>
  );
}
