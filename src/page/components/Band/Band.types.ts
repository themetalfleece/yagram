import type { ReactNode } from "react";

export interface BandProps {
  title: string;
  /** Left off the screen, but not off paper. */
  isHidden?: boolean | undefined;
  /** Fills the height that a page as high as the window has left. */
  isFitted?: boolean | undefined;
  /** On the raised surface's colour, to part it from its neighbours. */
  isTinted?: boolean | undefined;
  /** Stands beside the heading. */
  aside?: ReactNode;
  children: ReactNode;
}
