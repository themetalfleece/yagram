import type { Workspace, WorkspacesPart } from "#config/page-map.types.ts";

/** The arrow from a workspace to one it imports, by their paths in the repository. */
export interface ImportArrow {
  from: string;
  to: string;
  /** The arrow's SVG path. */
  path: string;
}

export interface WorkspacesDrawingProps {
  part: WorkspacesPart;
  isShown: boolean;
}

export interface WorkspaceDetailsProps {
  workspaces: Workspace[];
  workspace: Workspace;
}
