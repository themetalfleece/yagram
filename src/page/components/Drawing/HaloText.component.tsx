/** Hebrew, Arabic and the other letters that are written from right to left. */
const IS_FROM_RIGHT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

interface HaloTextProps {
  text: string;
  x: number;
  y: number;
  className: string | undefined;
  /** Whether what it belongs to is not on the drawing yet. */
  isOut?: boolean | undefined;
}

/** The halo of a text alone, to draw before letters that it could cover. */
export function Halo({ text, x, y, className, isOut = false }: HaloTextProps) {
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a text of a drawing takes no focus.
    <text
      x={x}
      y={y}
      className={className}
      data-out={isOut ? "" : undefined}
      aria-hidden="true"
      style={{ fill: "none", userSelect: "none" }}
    >
      {text}
    </text>
  );
}

/** The letters of a text whose halo is drawn already. */
export function Letters({
  text,
  x,
  y,
  className,
  isOut = false,
}: HaloTextProps) {
  return (
    <text
      x={x}
      y={y}
      className={className}
      data-out={isOut ? "" : undefined}
      style={{ stroke: "none" }}
    >
      {text}
    </text>
  );
}

/**
 * A text whose style gives it a halo with `paint-order: stroke`. Where a line runs both ways, a browser
 * paints it in pieces, each halo over the letters before it, so all of the halo is drawn first there.
 */
export function HaloText(props: HaloTextProps) {
  const { text, x, y, className, isOut = false } = props;
  if (!IS_FROM_RIGHT.test(text)) {
    return (
      <text x={x} y={y} className={className} data-out={isOut ? "" : undefined}>
        {text}
      </text>
    );
  }
  return (
    <>
      <Halo {...props} />
      <Letters {...props} />
    </>
  );
}
