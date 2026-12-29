import { InspectedDrawing } from "../SystemDrawing/InspectedDrawing.component.tsx";
import type { ChangedDrawingProps } from "./ChangesView.types.ts";
import styles from "./ChangesView.module.css";

/** The system's drawing with what is new, different or gone marked on it. */
export function ChangedDrawing({ drawing }: ChangedDrawingProps) {
  return (
    <>
      <p className={styles.quiet}>
        Each changed box says how. A removed one is dashed, or only in the list
        below when another box has its place now. A removed arrow has the same
        colour and dashes, unless a box at its end has moved: then it is only in
        the list.
      </p>
      <InspectedDrawing
        detailsId="changed-node-details"
        id="changes-drawing"
        system={drawing.system}
        path={[]}
        step={undefined}
        isShown
        changes={drawing}
      />
    </>
  );
}
