import type { ConnectionLabel, NodeKind } from "#config/map.types.ts";
import type {
  Change,
  MapChanges,
  PageDrawing,
  PageStep,
} from "#config/page-map.types.ts";

export interface SystemDrawingProps {
  /** Its element's id. `system-drawing` unless given. */
  id?: string | undefined;
  system: PageDrawing;
  /** Names the part of the page that scrolls. `System diagram` unless given. */
  title?: string | undefined;
  /** Every step of the flow or case shown, or nothing for a drawing that no steps play on. */
  path: PageStep[] | undefined;
  /** The step it is on. */
  step: PageStep | undefined;
  /** The kinds of box it is narrowed to, or none for all of them. The rest almost goes. */
  kinds: NodeKind[];
  /** The id of the box whose details are shown. */
  picked: string;
  onPick: (id: string) => void;
  /** Whether its view is the one on the page. A hidden drawing forgets how far it was scrolled. */
  isShown: boolean;
  /**
   * The boxes that join in this step, for a drawing that is built up. They are filled, and those
   * their arrows lead to outlined. Nothing fades.
   */
  added?: string[] | undefined;
  /** Marks what changed in place of fading what the flow does not use. */
  changes?:
    | Pick<NonNullable<MapChanges["drawing"]>, "nodes" | "arrows">
    | undefined;
}

/** The drawing keeps to itself which box is picked. */
export interface InspectedDrawingProps
  extends Omit<SystemDrawingProps, "kinds" | "picked" | "onPick"> {
  /** The id of the element with the picked box's details. */
  detailsId: string;
  /** Closes the details once it changes. Without one, they stay until they are closed. */
  opensFor?: number | undefined;
  /** The drawing keeps to the window's height, so nothing may take any of it. */
  isFitted?: boolean | undefined;
}

export interface ConnectionLabelProps {
  /** An arrow without one draws nothing. */
  label: ConnectionLabel | undefined;
  isBusy: boolean;
  /** Its arrow leads to no box of the kinds in sight. */
  isOut: boolean;
  /** Faded: its arrow has no part in the flow. */
  isFaded: boolean;
}

export interface NodeDetailsProps {
  system: PageDrawing;
  /** The box's. */
  id: string;
  /** The id of the element. */
  elementId: string;
  onClose: () => void;
  className?: string | undefined;
  /** What became of the arrows since an earlier version, by path. */
  changes?: Record<string, Change> | undefined;
}

export interface NodeLinksProps {
  title: string;
  links: string[];
}
