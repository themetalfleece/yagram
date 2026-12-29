import type { PageActor, PageMessage } from "#config/page-map.types.ts";

/** A message, with the step it belongs to. One step can send several. */
export type SequenceRow = Omit<PageMessage, "code"> & { step: number };

export interface SequenceDrawingProps {
  id: string;
  /** Says in words what the drawing shows. */
  label: string;
  actors: PageActor[];
  rows: SequenceRow[];
  /** The step whose messages are lit up. */
  stepIndex: number;
  onStep: (stepIndex: number) => void;
}

export interface MessageProps {
  row: SequenceRow;
  /** Whom it goes between, in words. */
  between: string;
  isBusy: boolean;
  /** The middle of the columns it goes between, and where its first line is. */
  from: number;
  to: number;
  y: number;
  /** Its number and text. */
  words: string;
  lines: string[];
  onStep: (stepIndex: number) => void;
}
