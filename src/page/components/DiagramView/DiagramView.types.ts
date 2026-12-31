import type {
  Excerpt,
  PageDiagram,
  PageDrawing,
  PageSequence,
  PageStep,
} from "#config/page-map.types.ts";

export interface DiagramViewProps {
  /** Starts the ids of what is in it. */
  id: string;
  diagram: PageDiagram;
  /** Whether its page is the one that shows, since a drawing out of sight cannot scroll. */
  isShown: boolean;
}

export interface PlainDrawingProps {
  id: string;
  drawing: PageDrawing;
  isShown: boolean;
}

export interface SteppedDrawingProps {
  id: string;
  /** What the steps play on: the system's drawing or a diagram's own. */
  drawing: PageDrawing;
  steps: PageStep[];
  isShown: boolean;
  /** The steps to put a word before, such as those that are new. */
  marked?: { indexes: Set<number>; word: string } | undefined;
}

export interface SequenceViewProps {
  id: string;
  sequence: PageSequence;
}

export interface StepCodeProps {
  /** The code of every step, or nothing for one without. */
  codes: (Excerpt | undefined)[];
  stepIndex: number;
}
