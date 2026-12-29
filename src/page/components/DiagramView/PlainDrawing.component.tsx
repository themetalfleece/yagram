import { InspectedDrawing } from "../SystemDrawing/InspectedDrawing.component.tsx";
import type { PlainDrawingProps } from "./DiagramView.types.ts";

/** A diagram without steps. Pressing a part says more of it. */
export function PlainDrawing({ id, drawing, isShown }: PlainDrawingProps) {
  return (
    <InspectedDrawing
      title={`Diagram: ${drawing.label}`}
      id={`${id}-drawing`}
      detailsId={`${id}-node-details`}
      system={drawing}
      path={undefined}
      step={undefined}
      isShown={isShown}
    />
  );
}
