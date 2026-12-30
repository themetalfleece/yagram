import type { ReactNode, Ref } from "react";
import type {
  Box,
  DrawnBox,
  NodeKind,
  NodeShape,
  Size,
  Zone,
} from "#config/map.types.ts";
import type { Change } from "#config/page-map.types.ts";

export interface DrawingProps {
  id: string;
  /** Names the part of the page that scrolls. */
  title: string;
  /** Says in words what the drawing shows. */
  label: string;
  size: Size;
  /** The part that scrolls, for a caller that moves it. */
  frameRef?: Ref<HTMLElement> | undefined;
  /** Fades the boxes no step uses, or whatever has no part in what is traced. */
  dims?: "unused" | "unrelated" | undefined;
  /** Whatever joins it fades in. */
  isBuilding?: boolean | undefined;
  /** Read from top to bottom, so it scrolls where another drawing would shrink. */
  isTall?: boolean | undefined;
  children: ReactNode;
}

export interface DrawnNodeProps {
  id: string;
  drawn: DrawnBox & {
    rows?: string[] | undefined;
    shape?: NodeShape | undefined;
    kind?: NodeKind | undefined;
  };
  /** Its details are shown. */
  isPicked: boolean;
  /** Filled: at work in the step shown, or part of what is traced. */
  isBusy: boolean;
  /** Outlined: some step of the flow uses it. */
  isUsed?: boolean | undefined;
  /** Almost gone: the drawing is narrowed to others. */
  isOut?: boolean | undefined;
  /** What became of it since an earlier version, written on it. */
  change?: Change | undefined;
  /** That is written at its right corner, since an arrow ends at the left one. */
  isChangeAtEnd?: boolean | undefined;
  /** The address names it, so the page goes to it. */
  isSought?: boolean | undefined;
  onPick: (id: string) => void;
}

export interface NodeOutlineProps {
  box: Box;
  shape: NodeShape;
}

export interface KindIconProps {
  kind: NodeKind;
}

export interface KindBadgeProps {
  box: Box;
  kind: NodeKind;
}

export interface NodeRowsProps {
  box: Box;
  rows: string[];
  /** Where the first row's line is. */
  top: number;
}

export interface ArrowProps {
  path: string;
  isBusy: boolean;
  /** Some step of the flow goes along it. */
  isUsed?: boolean | undefined;
  /** Almost gone: the drawing is narrowed to others. */
  isOut?: boolean | undefined;
  /** Dashed: not part of a request. */
  isLater?: boolean | undefined;
  change?: Change | undefined;
}

export type ZoneProps = Zone;
