import { DiagramView } from "../DiagramView/DiagramView.component.tsx";
import { SteppedDrawing } from "../DiagramView/SteppedDrawing.component.tsx";
import { ownSteps, stepsOf } from "./ChangesView.data.ts";
import type { WorkflowPathProps } from "./ChangesView.types.ts";

/** One way through a workflow, on the drawing of the version it is of. */
export function WorkflowPath({
  id,
  path,
  drawing,
  other,
  word,
}: WorkflowPathProps) {
  const { diagram } = path;
  const steps = stepsOf(path);
  const drawn = diagram?.kind === "graph" ? diagram.drawing : drawing;

  if (diagram !== undefined && steps.length === 0) {
    return <DiagramView id={id} diagram={diagram} isShown />;
  }
  return (
    drawn !== undefined && (
      <SteppedDrawing
        id={id}
        drawing={drawn}
        steps={steps}
        isShown
        marked={{ indexes: ownSteps({ path, other }), word }}
      />
    )
  );
}
