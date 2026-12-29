import type { DiagramViewProps } from "./DiagramView.types.ts";
import { PlainDrawing } from "./PlainDrawing.component.tsx";
import { SequenceView } from "./SequenceView.component.tsx";
import { SteppedDrawing } from "./SteppedDrawing.component.tsx";

/** A diagram of any kind. */
export function DiagramView({ id, diagram, isShown }: DiagramViewProps) {
  if (diagram.kind === "sequence") {
    return <SequenceView id={id} sequence={diagram.sequence} />;
  }
  if (diagram.kind === "graph") {
    const { drawing, steps } = diagram;
    return steps.length === 0 ? (
      <PlainDrawing id={id} drawing={drawing} isShown={isShown} />
    ) : (
      <SteppedDrawing
        id={id}
        drawing={drawing}
        steps={steps}
        isShown={isShown}
      />
    );
  }
  const unknown: never = diagram;
  throw new Error(`Unknown diagram: ${JSON.stringify(unknown)}`);
}
