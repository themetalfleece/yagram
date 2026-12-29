import type { ReactNode } from "react";

export interface StageProps {
  /** The step it is on, with the way to the next. */
  bar?: ReactNode;
  drawing: ReactNode;
  /** What is read beside the drawing. */
  children: ReactNode;
  /** On a narrow window, what is read comes before the drawing in place of after it. */
  isTextFirst?: boolean | undefined;
  /** Whether it fills what the window has left, where it is large enough, so only the list scrolls. */
  isFitted?: boolean | undefined;
}
