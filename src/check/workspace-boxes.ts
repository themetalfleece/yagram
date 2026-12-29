import { areInOneCycle, reachByImports } from "../code/import-cycles.ts";
import type { WorkspacesPart } from "../config/page-map.types.ts";
import { checkBoxes } from "./boxes.ts";

/** Boxes that overlap or leave the drawing, and workspaces not above what they import. */
export function checkWorkspaceBoxes({
  workspaces,
  size,
}: WorkspacesPart): string[] {
  const reach = reachByImports(workspaces);
  const climbing = workspaces.flatMap(({ path, box, imports }) =>
    workspaces
      .filter(
        (other) =>
          imports.includes(other.path) &&
          !areInOneCycle({ reach, paths: [path, other.path] }) &&
          other.box.y < box.y + box.height
      )
      .map(
        (other) =>
          `In the drawing of the workspaces, ${path} must be above ${other.path}, which it imports.`
      )
  );
  return [
    ...checkBoxes({ drawing: "workspaces", boxes: workspaces, size }),
    ...climbing,
  ];
}
