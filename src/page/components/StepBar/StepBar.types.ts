export interface StepBarProps {
  /** Starts the ids of what is in it, where a page has several. */
  id?: string | undefined;
  /** What the steps are of. */
  title?: string | undefined;
  /** What each step says. */
  texts: string[];
  /** Leaves out what the step says, for a page that has it right under the bar. */
  isBrief?: boolean | undefined;
  stepIndex: number;
  onStep: (stepIndex: number) => void;
}
