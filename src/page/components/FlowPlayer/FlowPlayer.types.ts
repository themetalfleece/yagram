import type { MouseEventHandler, Ref } from "react";
import type { Citation, PageCase, PageStep } from "#config/page-map.types.ts";
import type { Found } from "#page/model/flow-finder.ts";

/** A document, and the numbers a flow tells of it. */
export interface CitedDocument {
  name: string;
  numbers: string[];
}

export interface FlowPlayerProps {
  citations: Citation[];
  shown: Found;
  /** Every step of what is shown. */
  path: PageStep[];
  stepIndex: number;
  onStep: (stepIndex: number) => void;
  onOpen: (found: Found) => void;
}

export interface FlowStepsProps {
  ref: Ref<HTMLOListElement>;
  path: PageStep[];
  flowCase: PageCase | undefined;
  stepIndex: number;
  /** Gets the step's index as the button's `value`. */
  onStep: MouseEventHandler<HTMLButtonElement>;
}

export interface FlowCasesProps {
  cases: PageCase[];
  picked: PageCase | undefined;
  /** Gets the case's id as the button's `value`. */
  onPick: MouseEventHandler<HTMLButtonElement>;
}

export interface FlowCitationProps {
  citation: Citation;
  shown: Found;
}
