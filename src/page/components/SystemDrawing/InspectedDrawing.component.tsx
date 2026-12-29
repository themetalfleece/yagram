import type { CSSProperties } from "react";
import { clsx } from "clsx";
import { KindKey } from "../KindKey/KindKey.component.tsx";
import { useKinds } from "../KindKey/KindKey.hooks.ts";
import { NodeDetails } from "./NodeDetails.component.tsx";
import { SystemDrawing } from "./SystemDrawing.component.tsx";
import { isRoomy } from "./SystemDrawing.data.ts";
import { useInspected } from "./SystemDrawing.hooks.ts";
import type { InspectedDrawingProps } from "./SystemDrawing.types.ts";
import styles from "./InspectedDrawing.module.css";

/** Hands the room there is to the stylesheet. */
function roomStyle(room: number) {
  const style: CSSProperties & { "--room": string } = {
    "--room": `${Math.round(room)}px`,
  };
  return style;
}

/**
 * A drawing that tells of the box that is pressed: beside it where there is room, or where the
 * drawing is large or keeps to a height, and otherwise under the drawing.
 */
export function InspectedDrawing({
  detailsId,
  system,
  changes,
  opensFor,
  isFitted = false,
  ...drawing
}: InspectedDrawingProps) {
  const { picked, place, wrapperRef, handlePick, handleClose } = useInspected({
    opensFor,
  });
  const { kinds, handleToggle } = useKinds(system.nodes);
  const node = system.nodes[picked];

  return (
    <div
      ref={wrapperRef}
      className={clsx(
        styles.wrapper,
        (isFitted || isRoomy(system.size) || place.hasRoom) && styles.over
      )}
    >
      <SystemDrawing
        {...drawing}
        system={system}
        changes={changes}
        kinds={kinds}
        picked={picked}
        onPick={handlePick}
      />
      <KindKey nodes={system.nodes} shown={kinds} onToggle={handleToggle} />
      {/* There before what it tells, since what comes together with it may not be read out. */}
      <div className={styles.live} aria-live="polite">
        {node !== undefined && (
          <div
            // Another box is told of from its start, however far the last one was scrolled.
            key={picked}
            data-details=""
            className={clsx(styles.side, place.isAtEnd && styles.atEnd)}
            style={roomStyle(place.room)}
          >
            <NodeDetails
              system={system}
              id={picked}
              elementId={detailsId}
              changes={changes?.arrows}
              onClose={handleClose}
              className={styles.card}
            />
          </div>
        )}
      </div>
    </div>
  );
}
