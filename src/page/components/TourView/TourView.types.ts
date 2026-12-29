import type { PageSystem, PageTourStep } from "#config/page-map.types.ts";

export interface TourViewProps {
  system: PageSystem;
  /** The step it is on. The one after the last has the whole system. */
  stepIndex: number;
  /** Where the flows are, for whoever is done. */
  flowsAddress: string;
  onStep: (stepIndex: number) => void;
}

export interface TourStepProps {
  step: PageTourStep;
  /** What its new arrows carry, a line each. */
  links: string[];
  /** The way to where the reader sees it at work. */
  next: { address: string; words: string } | undefined;
}
